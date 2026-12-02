import { randomBytes,randomUUID,scrypt as scryptCallback,timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { DomainError } from './domain.mjs';

const scrypt=promisify(scryptCallback);
export const reviewerSessionMs=15*60*1000;
export const reviewerLockMs=5*60*1000;
export const reviewerRoles=['module_trainer','final_reviewer','admin'];

export async function createReviewerAccess(name,pin,confirmation){
  if(typeof name!=='string'||name.trim().length<2||name.trim().length>80)throw new DomainError('Enter the reviewer’s name between 2 and 80 characters.');
  if(typeof pin!=='string'||!/^\d{6}$/.test(pin))throw new DomainError('Choose a six-digit reviewer PIN.');
  if(pin!==confirmation)throw new DomainError('The PINs do not match.');
  const salt=randomBytes(32).toString('hex');
  const hash=(await scrypt(pin,salt,64)).toString('hex');
  return {id:randomUUID(),name:name.trim(),salt,hash,attempts:0,lockedUntil:0};
}

// Failed attempts are returned, not thrown, so the caller can persist the
// rate-limit counter even when the verification request is rejected.
export async function verifyReviewerAccess(security,pin,now=Date.now()){
  if(!security?.hash)return {ok:false,status:409,error:'Set up the reviewer PIN on this computer first.'};
  if(security.lockedUntil>now)return {ok:false,status:429,error:'Reviewer access is temporarily locked. Try again after five minutes.'};
  if(security.lockedUntil){security.attempts=0;security.lockedUntil=0;}
  const validFormat=typeof pin==='string'&&/^\d{6}$/.test(pin);
  const actual=await scrypt(validFormat?pin:'invalid',security.salt,64);
  const expected=Buffer.from(security.hash,'hex');
  if(validFormat&&actual.length===expected.length&&timingSafeEqual(actual,expected)){
    security.attempts=0;security.lockedUntil=0;return {ok:true};
  }
  security.attempts=(security.attempts||0)+1;
  if(security.attempts>=5){security.lockedUntil=now+reviewerLockMs;return {ok:false,status:429,error:'Five incorrect PIN attempts. Reviewer access is locked for five minutes.'};}
  return {ok:false,status:403,error:'The reviewer PIN is incorrect.'};
}

export function hasReviewerAccess(session,security,now=Date.now()){
  return Boolean(reviewerRoles.includes(session?.role)&&security?.id&&session.reviewerId===security.id&&session.reviewerUntil>now);
}

export function leaveReviewerAccess(session){
  session.role='learner';delete session.reviewerUntil;delete session.reviewerId;
  delete session.reviewerKey;
}
