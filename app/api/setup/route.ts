import { setPasswordSession } from '../../../lib/password-recovery';
import { NextResponse } from 'next/server';
import { createHash,timingSafeEqual } from 'node:crypto';
import { adminDb,guardLocal,guardOrigin,isCloud,localTransaction,supabaseServer } from '../../../lib/server';
import { DomainError } from '../../../lib/domain.mjs';
import { validatePassword } from '../../../lib/password-auth.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request){try{
  guardLocal(request);guardOrigin(request);
  const host=new URL('http://'+request.headers.get('host')).hostname;
  if(!isCloud()||!['localhost','127.0.0.1','[::1]'].includes(host)||process.env.VERCEL||process.env.CF_PAGES)throw new DomainError('Initial setup is available only on this computer.',403);
  const body=await request.json();
  if(typeof body.token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(body.token))throw new DomainError('Use your private Super Admin setup link.',403);
  const result=await localTransaction(async local=>{
    const setup=local.adminBootstrap;
    if(!setup||setup.used||setup.expiresAt<Date.now()||!timingSafeEqual(Buffer.from(setup.tokenHash,'hex'),createHash('sha256').update(body.token).digest()))throw new DomainError('This setup link has expired or was already used.',410);
    const db=adminDb();const {data:p,error}=await db.from('profiles').select('role,active').eq('id',setup.userId).single();
    if(error||p?.role!=='admin'||p.active)throw new DomainError('This setup link is no longer available.',410);
    if(body.type==='inspect')return {email:setup.email};
    if(body.type!=='complete')throw new DomainError('Unknown setup action.');
    validatePassword(body.password,body.confirmPassword);
    const {error:passwordError}=await db.auth.admin.updateUserById(setup.userId,{password:body.password});if(passwordError)throw new DomainError('The password could not be saved.',400);
    const {error:activateError}=await db.from('profiles').update({active:true,activated_at:new Date().toISOString()}).eq('id',setup.userId).eq('active',false);if(activateError)throw new DomainError('Admin access could not be activated.',503);
    setup.used=true;return {email:setup.email,complete:true};
  });
  if(result.complete){const {data:auth,error}=await (await supabaseServer()).auth.signInWithPassword({email:result.email,password:body.password});if(!error&&auth.user){const {data:p}=await adminDb().from('profiles').select('password_version').eq('id',auth.user.id).single();if(p)await setPasswordSession(auth.user.id,p.password_version);}return NextResponse.json({ok:true,signInRequired:Boolean(error)});}
  return NextResponse.json(result);
}catch(e){return NextResponse.json({error:e instanceof DomainError?e.message:'Setup could not be completed.'},{status:e instanceof DomainError?e.status:500});}}
