import { clearPasswordSession } from '../../../lib/password-recovery';
import { cookies } from 'next/headers';
import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { actor,accessibleEnrollments,guardLocal,guardOrigin,isCloud,isConfigured,localTransaction,adminDb } from '../../../lib/server';
import { createEnrollment,applyAction,DomainError,archiveMarkdown,getStatus } from '../../../lib/domain.mjs';
import { snapshot as payload } from '../../../lib/snapshot';
import { reviewIdentity,sourceReviewer,requireModuleAssignment } from '../../../lib/access-directory.mjs';
import { createReviewerAccess,verifyReviewerAccess,reviewerSessionMs,leaveReviewerAccess,reviewerRoles } from '../../../lib/reviewer-access.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
function fail(e:unknown){if(!(e instanceof DomainError))console.error('Unexpected validation error:',e instanceof Error?e.stack:'Unknown error');return NextResponse.json({error:e instanceof DomainError?e.message:'The record could not be saved. Please try again.'},{status:e instanceof DomainError?e.status:500});}
export async function GET(request:Request){try{guardLocal(request);return NextResponse.json(await payload(await actor(request)));}catch(e){return fail(e);}}
export async function POST(request:Request){try{
  guardLocal(request);guardOrigin(request);
  if(Number(request.headers.get('content-length')||0)>20000)throw new DomainError('Request is too large.',413);
  const body=await request.json();const jar=await cookies();
  if(body.type==='logout'){
    if(!isCloud()){const a=await actor(request);if(a?.token)await localTransaction(d=>{delete d.sessions[a!.token];});jar.delete('pc-validation');}
    else{const {supabaseServer}=await import('../../../lib/server');await (await supabaseServer()).auth.signOut();}
    await clearPasswordSession();return NextResponse.json({ok:true});
  }
  let a=await actor(request);
  if(body.type==='enroll'){
    if(isCloud())throw new DomainError('Your learning record is created when the Super Admin activates your account.',403);
    if(a?.role && a.role!=='learner')throw new DomainError('Only learners can start an enrollment.',403);
    if(a && (await accessibleEnrollments(a)).length)throw new DomainError('Your validation enrollment already exists.',409);
    const id=randomUUID();const userId=isCloud()?a?.userId:randomUUID();
    if(!userId)throw new DomainError('Sign in with your account first.',401);
    const e=createEnrollment(id,userId,isCloud()?a!.name:body.name,body.department);
    if(!isCloud()){
      const token=randomUUID();await localTransaction(d=>{d.enrollments[id]=e;d.sessions[token]={enrollmentId:id,role:'learner'};});
      jar.set('pc-validation',token,{httpOnly:true,sameSite:'strict',path:'/',maxAge:60*60*24*30});
    }else{const {error}=await adminDb().from('validation_enrollments').insert({id,learner_id:userId,record:e,revision:0});if(error)throw new DomainError('Enrollment could not be created.',409);}
    a=await actor(request);return NextResponse.json(await payload(a));
  }
  if(body.type==='setup-reviewer'){
    if(isCloud())throw new DomainError('Reviewer permissions are managed through password accounts in cloud mode.',403);
    await localTransaction(async d=>{
      if(!reviewerRoles.includes(body.role))throw new DomainError('Choose a valid workspace.');
      const person=body.role==='module_trainer'?sourceReviewer(body.reviewerKey):null;
      if(reviewIdentity(d,body.role,person?.id)?.hash)throw new DomainError('This workspace is already configured. Enter its existing PIN.',409);
      const configured=await createReviewerAccess(person?.name||body.reviewerName,body.pin,body.pinConfirmation);
      const existing=[...Object.values(d.reviewerSecurity||{}),...Object.values(d.moduleReviewers||{})] as any[];
      for(const other of existing)if(other?.hash&&(await verifyReviewerAccess({...other,attempts:0,lockedUntil:0},body.pin)).ok)throw new DomainError('Choose a different PIN for each reviewer and the Admin workspace.');
      if(person)d.moduleReviewers={...d.moduleReviewers,[person.id]:configured};
      else d.reviewerSecurity={...d.reviewerSecurity,[body.role]:configured};
    });
    return NextResponse.json(await payload(await actor(request)));
  }
  if(body.type==='persona'){
    if(isCloud())throw new DomainError('Local workspace switching is disabled for password accounts.',403);
    if(!['learner',...reviewerRoles].includes(body.role))throw new DomainError('Unknown workspace.');
    if(reviewerRoles.includes(body.role)){
      const token=a?.token||randomUUID();
      const verdict=await localTransaction(async d=>{
        const person=body.role==='module_trainer'?sourceReviewer(body.reviewerKey):null;
        const security=reviewIdentity(d,body.role,person?.id);
        const result=await verifyReviewerAccess(security,body.pin);
        if(result.ok){const session=d.sessions[token]||(d.sessions[token]={role:'learner'});session.role=body.role;session.reviewerId=security.id;session.reviewerKey=person?.id;session.reviewerUntil=Date.now()+reviewerSessionMs;}
        return result;
      });
      if(!verdict.ok)throw new DomainError(verdict.error,verdict.status);
      if(!a)jar.set('pc-validation',token,{httpOnly:true,sameSite:'strict',path:'/',maxAge:60*60*24*30});
    }else{
      if(!a)throw new DomainError('Start a learning session first.',401);
      await localTransaction(d=>leaveReviewerAccess(d.sessions[a!.token]));
    }
    return NextResponse.json(await payload(await actor(request)));
  }
  if(!a)throw new DomainError('Start a validation session first.',401);
  const visible=await accessibleEnrollments(a);const existing=visible.find(e=>e.id===body.enrollmentId);
  if(!existing)throw new DomainError('This learning record is not accessible.',403);
  if(body.type==='export')return NextResponse.json({markdown:archiveMarkdown(existing)});
  if(body.revision!==existing.revision)throw new DomainError('This record changed in another window. Refresh before saving.',409);
  if(body.type==='module-review')requireModuleAssignment(a,existing.moduleId);
  const updated=applyAction(existing,body,a);
  if(!isCloud())await localTransaction(d=>{if(d.enrollments[existing.id].revision!==existing.revision)throw new DomainError('This record changed. Refresh before saving.',409);d.enrollments[existing.id]=updated;});
  else{const {data,error}=await adminDb().from('validation_enrollments').update({record:updated,revision:updated.revision}).eq('id',existing.id).eq('revision',existing.revision).select('id');if(error||!data?.length)throw new DomainError('The record changed or could not be saved. Refresh and try again.',409);}
  return NextResponse.json(await payload(a));
}catch(e){return fail(e);}}
