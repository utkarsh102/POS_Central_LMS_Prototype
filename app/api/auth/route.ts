import { NextResponse } from 'next/server';
import { actor,adminDb,guardLocal,guardOrigin,isCloud,supabaseServer } from '../../../lib/server';
import { DomainError } from '../../../lib/domain.mjs';
import { loginEmail,registrationInput,validatePassword } from '../../../lib/password-auth.mjs';
import { setPasswordSession,clearPasswordSession,replacePassword } from '../../../lib/password-recovery';
import { createHash } from 'node:crypto';
export const runtime='nodejs';export const dynamic='force-dynamic';
async function limit(email:string,purpose:string){
  for(const bucket of ['global',purpose+'-'+createHash('sha256').update(email).digest('hex')]){
    const {data:allowed,error}=await adminDb().rpc('allow_learning_registration',{p_bucket:bucket});
    if(error)throw new DomainError('Account requests are temporarily unavailable.',503);
    if(!allowed)throw new DomainError('Too many attempts. Please try again in 15 minutes.',429);
  }
}
export async function POST(request:Request){try{
  guardLocal(request);guardOrigin(request);
  if(!isCloud())throw new DomainError('Password accounts require database mode.',503);
  if(Number(request.headers.get('content-length')||0)>12000)throw new DomainError('Request is too large.',413);
  const body=await request.json(),db=adminDb();
  if(body.type==='forgot-password'){
    const email=loginEmail(body.email);await limit(email,'recovery');
    const {error}=await db.from('profiles').update({password_reset_requested_at:new Date().toISOString()}).eq('email_login',email).neq('role','admin').is('password_reset_requested_at',null);
    if(error)throw new DomainError('The request could not be saved. Please try again.',503);
    return NextResponse.json({ok:true,message:'If this employee account exists, your request is now visible to the Super Admin. Contact operations@poscentral.com to verify your identity and receive a temporary password. No email is sent automatically.'});
  }
  if(body.type==='register'){
    const input=registrationInput(body);await limit(input.email,'registration');
    const {data:existing,error:lookupError}=await db.from('profiles').select('id').eq('email_login',input.email).maybeSingle();
    if(lookupError)throw new DomainError('Registration is temporarily unavailable.',503);
    if(existing)throw new DomainError('This email is already registered. Sign in or use Forgot password.',409);
    const {error}=await db.auth.admin.createUser({email:input.email,password:input.password,email_confirm:true,user_metadata:{full_name:input.name,department:input.department}});
    if(error){if(error.code==='email_exists'||error.code==='user_already_exists')throw new DomainError('This email is already registered. Sign in or use Forgot password.',409);throw new DomainError('Registration could not be completed. Please try again or contact your Super Admin.',400);}
    return NextResponse.json({ok:true,message:'Account created. Your Super Admin must activate it before you can sign in.'},{status:201});
  }
  if(body.type==='change-password'){
    const a:any=await actor(request,true);if(!a||!a.passwordChangeRequired)throw new DomainError('Sign in with your temporary password first.',403);
    validatePassword(body.password,body.confirmPassword);
    if(typeof body.currentPassword!=='string'||!body.currentPassword||body.currentPassword.length>128)throw new DomainError('Enter your temporary password.');
    if(body.password===body.currentPassword)throw new DomainError('Choose a different password from your temporary password.');
    const sb=await supabaseServer();const {error:checkError}=await sb.auth.signInWithPassword({email:a.email,password:body.currentPassword});
    if(checkError)throw new DomainError('The temporary password is incorrect.',401);
    const {data:p,error}=await db.from('profiles').select('*').eq('id',a.userId).single();
    if(error||p.password_version!==a.passwordVersion)throw new DomainError('Your password changed. Sign in again.',409);
    await replacePassword(p,body.password,body.confirmPassword,false);
    await sb.auth.signOut();await clearPasswordSession();
    return NextResponse.json({ok:true,message:'Password changed. Sign in with your new password.'});
  }
  if(body.type!=='login')throw new DomainError('Unknown account action.');
  const email=loginEmail(body.email);
  if(typeof body.password!=='string'||!body.password||body.password.length>128)throw new DomainError('Enter your password.');
  const {data:before,error:beforeError}=await db.from('profiles').select('password_version,password_change_busy').eq('email_login',email).maybeSingle();
  if(beforeError)throw new DomainError('Sign-in is temporarily unavailable.',503);
  const sb=await supabaseServer();const {data:auth,error}=await sb.auth.signInWithPassword({email,password:body.password});
  if(error)throw new DomainError(error.status===429?'Too many sign-in attempts. Please try again later.':'Email or password is incorrect.',error.status===429?429:401);
  try{
    const {data:p,error}=await db.from('profiles').select('password_version,password_change_busy').eq('id',auth.user.id).single();
    if(error||!before||before.password_change_busy||p.password_change_busy||p.password_version!==before.password_version)throw new DomainError('Your password changed during sign-in. Please try again.',409);
    await setPasswordSession(auth.user.id,p.password_version);
    const a:any=await actor(request,true);if(!a)throw new DomainError('Sign-in could not be completed.',401);
    return NextResponse.json({ok:true,passwordChangeRequired:a.passwordChangeRequired});
  }catch(e){await sb.auth.signOut();await clearPasswordSession();throw e;}
}catch(e){return NextResponse.json({error:e instanceof DomainError?e.message:'The account request could not be completed.'},{status:e instanceof DomainError?e.status:500});}}
