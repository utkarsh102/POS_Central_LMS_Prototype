import { createHash,randomBytes,randomUUID } from 'node:crypto';
import { departments } from './curriculum.mjs';
import { DomainError } from './domain.mjs';

export const hashInvite=token=>createHash('sha256').update(token).digest('hex');
export function newInvitation(input,actor,now=Date.now()){
  if(typeof input.name!=='string'||input.name.trim().length<2||input.name.trim().length>80)throw new DomainError('Enter an employee name between 2 and 80 characters.');
  if(typeof input.email!=='string'||input.email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(input.email))throw new DomainError('Enter a valid employee email address.');
  if(!departments.includes(input.department))throw new DomainError('Choose the employee’s department.');
  const expires=Date.parse(input.expiresAt);if(!Number.isFinite(expires)||expires<=now)throw new DomainError('Choose a future invitation expiry date and time.');
  const token=randomBytes(32).toString('base64url');
  return {token,record:{id:randomUUID(),name:input.name.trim(),email:input.email.trim().toLowerCase(),department:input.department,expiresAt:new Date(expires).toISOString(),createdAt:new Date(now).toISOString(),createdBy:actor.userId,createdByName:actor.name,tokenHash:hashInvite(token),revision:0,status:'draft',acceptedAt:null,enrollmentId:null,revokedAt:null,emailAcceptedAt:null}};
}
export function invitationStatus(invite,now=Date.now()){
  if(invite.revokedAt)return 'Revoked';if(invite.acceptedAt)return 'Accepted';if(Date.parse(invite.expiresAt)<=now)return 'Expired';
  return ({draft:'Draft',sending:'Sending',email_accepted:'Email accepted',email_failed:'Email failed'})[invite.status]||'Draft';
}
export function assertInvitationActive(invite,now=Date.now()){
  if(!invite||invite.revokedAt||invite.acceptedAt||Date.parse(invite.expiresAt)<=now)throw new DomainError('This invitation is invalid, expired, revoked, or already used.',410);
}
export function publicInvitation(invite){const {tokenHash,...safe}=invite;return {...safe,statusLabel:invitationStatus(invite)};}
export function inviteUrl(baseUrl,token){return new URL(`/invite#${token}`,baseUrl).href;}
export function invitationEmail(invite,url){return {subject:'Your POS Central learning journey starts here',body:`Hi ${invite.name},\n\nYou’re invited to start your ${invite.department} onboarding at POS Central.\n\nOpen your personal invitation:\n${url}\n\nThis invitation can be used once and expires on ${new Date(invite.expiresAt).toLocaleString('en-AU',{timeZone:'Asia/Kolkata',dateStyle:'long',timeStyle:'short'})} IST.\n\nAll onboarding activities are required. Your department changes their learning priority. Your module reviewers will check your work, followed by final approval.\n\nPOS Central Learning Hub`};}
