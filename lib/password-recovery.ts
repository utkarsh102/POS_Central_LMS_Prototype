import { cookies } from 'next/headers';
import { createHmac,randomUUID,timingSafeEqual } from 'node:crypto';
import { adminDb } from './server';
import { DomainError } from './domain.mjs';
import { validatePassword } from './password-auth.mjs';

// A server-signed credential generation prevents old LMS sessions from becoming
// usable again after the employee completes a password reset.
const cookieName='pc-password-session';
function proof(userId:string,version:string){return createHmac('sha256',process.env.SUPABASE_SECRET_KEY!).update(`${userId}:${version}`).digest('hex');}
export async function setPasswordSession(userId:string,version:string){(await cookies()).set(cookieName,proof(userId,version),{httpOnly:true,sameSite:'strict',secure:process.env.APP_URL?.startsWith('https://'),path:'/',maxAge:60*60*24*30});}
export async function clearPasswordSession(){(await cookies()).delete(cookieName);}
export async function validPasswordSession(userId:string,version:string){const value=(await cookies()).get(cookieName)?.value;if(!value||!/^[a-f0-9]{64}$/.test(value))return false;return timingSafeEqual(Buffer.from(value,'hex'),Buffer.from(proof(userId,version),'hex'));}

export async function replacePassword(profile:any,password:string,confirmation:string,temporary:boolean){
  validatePassword(password,confirmation);
  const db=adminDb(),version=randomUUID();
  // Compare-and-set serializes password changes across server instances. On an
  // Auth failure we leave access blocked until a successful administrator retry.
  const {data:locked,error:lockError}=await db.from('profiles').update({password_version:version,password_change_required:true,password_change_busy:true}).eq('id',profile.id).eq('password_version',profile.password_version).eq('password_change_busy',false).select('id');
  if(lockError||!locked?.length)throw new DomainError('Another password change is in progress. Refresh and try again.',409);
  try{
    const {error}=await db.auth.admin.updateUserById(profile.id,{password});
    if(error)throw new DomainError('The password could not be saved. Use a different password and try again.',400);
    const {data:saved,error:saveError}=await db.from('profiles').update({password_change_required:temporary,password_change_busy:false,password_reset_requested_at:null}).eq('id',profile.id).eq('password_version',version).select('id');
    if(saveError||!saved?.length)throw new DomainError('Password access could not be finalized. Contact your Super Admin.',503);
    return version;
  }catch(e){await db.from('profiles').update({password_change_busy:false}).eq('id',profile.id).eq('password_version',version);throw e;}
}
