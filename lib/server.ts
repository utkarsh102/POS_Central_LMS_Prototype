import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { DomainError } from './domain.mjs';
import { hasReviewerAccess,leaveReviewerAccess } from './reviewer-access.mjs';
import { reviewIdentity,moduleReviewers } from './access-directory.mjs';
import { validPasswordSession } from './password-recovery';

export const isCloud = () => process.env.LMS_MODE === 'supabase';
export const isConfigured = () => Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY && process.env.SUPABASE_SECRET_KEY);
const file=path.join(process.cwd(),process.env.LMS_DATA_DIR||'.local-data','validation.json');
let queue: Promise<unknown> = Promise.resolve();
type LocalData = { sessions: Record<string,{enrollmentId?:string;role:string;reviewerUntil?:number;reviewerId?:string;reviewerKey?:string}>, enrollments: Record<string,any>, reviewerSecurity?:any,moduleReviewers?:Record<string,any>,invitations?:Record<string,any>,adminBootstrap?:any };
export async function localTransaction<T>(fn:(data:LocalData)=>T|Promise<T>):Promise<T> {
  const op=queue.then(async()=>{
    await mkdir(path.dirname(file),{recursive:true});
    let data:LocalData;try{data=JSON.parse(await readFile(file,'utf8'));}catch(e:any){if(e.code!=='ENOENT')throw e;data={sessions:{},enrollments:{}};}
    const result=await fn(data);
    const temp=`${file}.${randomUUID()}.tmp`;await writeFile(temp,JSON.stringify(data,null,2));
    // Windows sync/indexing can briefly hold the destination open. Keep the
    // atomic replacement and retry transient sharing errors before failing.
    for(let attempt=0;;attempt++){
      try{await rename(temp,file);break;}catch(e:any){if(attempt>=6||!['EPERM','EACCES','EBUSY'].includes(e.code))throw e;await delay(30*2**attempt);}
    }
    return result;
  });queue=op.catch(()=>{});return op;
}
export function guardLocal(request:Request){
  const target=new URL(request.url);const host=request.headers.get('host');const hostname=host?new URL(`${target.protocol}//${host}`).hostname:target.hostname;
  if(!isCloud() && (!['localhost','127.0.0.1','[::1]'].includes(hostname)||process.env.VERCEL||process.env.CF_PAGES))throw new DomainError('Local demonstration mode is available only on this computer. Configure Supabase before hosting.',503);
  if(isCloud()&&!isConfigured())throw new DomainError('Database configuration is incomplete.',503);
}
export function guardOrigin(request:Request){const origin=request.headers.get('origin'),url=new URL(request.url);const expected=isCloud()?new URL(process.env.APP_URL||request.url).origin:`${url.protocol}//${request.headers.get('host')||url.host}`;if(!origin||origin!==expected)throw new DomainError('Request origin is not allowed.',403);}
export async function supabaseServer(){
  const jar=await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{
    cookies:{getAll:()=>jar.getAll(),setAll(values){values.forEach(({name,value,options})=>jar.set(name,value,options));}},
  });
}
export function adminDb(){return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SECRET_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});}
export async function actor(request:Request,allowPasswordChange=false){
  guardLocal(request);
  if(!isCloud()){
    const token=(await cookies()).get('pc-validation')?.value;
    if(!token)return null;
    return localTransaction(data=>{
      const session=data.sessions[token];if(!session)return null;
      const enrollment=session.enrollmentId?data.enrollments[session.enrollmentId]:null;
      const reviewerKey=session.reviewerKey||moduleReviewers.find(r=>reviewIdentity(data,'module_trainer',r.id)?.id===session.reviewerId)?.id;
      const security=reviewIdentity(data,session.role,reviewerKey);
      if(session.role!=='learner'&&!hasReviewerAccess(session,security))leaveReviewerAccess(session);
      if(session.role==='learner'&&!enrollment)return null;
      const person=moduleReviewers.find(r=>r.id===reviewerKey);
      return {role:session.role,userId:session.role==='learner'?enrollment.userId:`local-${session.role}-${security.id}`,name:session.role==='learner'?enrollment.name:security.name,enrollmentId:enrollment?.id||'',token,reviewerUntil:session.reviewerUntil||null,reviewerKey:reviewerKey||null,assignedModuleIds:session.role==='module_trainer'?person?.moduleIds||[]:[],email:null};
    });
  }
  const sb=await supabaseServer();const {data:{user},error}=await sb.auth.getUser();
  if(error||!user)return null;
  if(!user.identities?.some(i=>i.provider==='email')||!user.email_confirmed_at)throw new DomainError('Sign in with your registered email and password.',403);
  const {data:profile,error:profileError}=await adminDb().from('profiles').select('id,display_name,role,active,source_reviewer_id,password_version,password_change_required,password_change_busy').eq('id',user.id).single();
  if(profileError||!profile?.active)throw new DomainError('Your account is awaiting activation or has been deactivated. Contact your Super Admin.',403);
  if(profile.password_change_busy||!await validPasswordSession(user.id,profile.password_version))throw new DomainError('Your sign-in has expired. Sign out and sign in again.',401);
  if(profile.password_change_required&&!allowPasswordChange)throw new DomainError('Replace your temporary password before continuing.',428);
  const source=moduleReviewers.find(r=>r.id===profile.source_reviewer_id);
  if(profile.role==='module_trainer'&&!source)throw new DomainError('Your module reviewer account is not mapped to its ClickUp trainer. Contact the administrator.',403);
  return {role:profile.role,userId:user.id,name:profile.display_name,enrollmentId:'',token:'',reviewerUntil:null,reviewerKey:source?.id||null,assignedModuleIds:source?.moduleIds||[],email:user.email||null,passwordChangeRequired:profile.password_change_required,passwordVersion:profile.password_version};
}
export async function accessibleEnrollments(a:any){
  if(!isCloud())return localTransaction(d=>Object.values(d.enrollments).filter(e=>a.role==='learner'?e.userId===a.userId:a.role==='module_trainer'?a.assignedModuleIds.includes(e.moduleId):true));
  const db=adminDb();let query=db.from('validation_enrollments').select('id,learner_id,record,revision');
  if(a.role==='learner')query=query.eq('learner_id',a.userId);
  else if(a.role!=='admin'){
    if(!['module_trainer','final_reviewer'].includes(a.role))throw new DomainError('This workspace is not available to your account.',403);
    if(a.role==='module_trainer'){
      if(!a.assignedModuleIds.length)return [];
    }else{
    const {data:assignments,error:assignmentError}=await db.from('reviewer_assignments').select('learner_id').eq('reviewer_id',a.userId).eq('kind',a.role);
    if(assignmentError)throw new DomainError('Unable to load reviewer assignments. Check the database migration.',503);
    const ids=(assignments||[]).map(row=>row.learner_id);if(!ids.length)return [];
    query=query.in('learner_id',ids);
    }
  }
  const {data,error}=await query;if(error)throw new DomainError('Unable to load learning records. Check the database migration.',503);
  return (data||[]).map(row=>({...row.record,id:row.id,userId:row.learner_id,revision:row.revision})).filter(e=>a.role!=='module_trainer'||a.assignedModuleIds.includes(e.moduleId));
}
