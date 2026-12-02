import { cookies } from 'next/headers';
import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { actor,adminDb,guardLocal,guardOrigin,isCloud,localTransaction,accessibleEnrollments } from '../../../lib/server';
import { DomainError,createEnrollment } from '../../../lib/domain.mjs';
import { hashInvite,assertInvitationActive } from '../../../lib/invitations.mjs';
import { findInvitation } from '../../../lib/invitation-store';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request){try{
  if(isCloud())throw new DomainError('Invitation registration is disabled. Create an account from the sign-in page.',410);
  guardLocal(request);guardOrigin(request);const body=await request.json();const jar=await cookies();
  const token=body.token||jar.get('pc-invitation')?.value;
  if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))throw new DomainError('Open the personal invitation link from your email.',400);
  const hash=hashInvite(token),invite=await findInvitation(hash);assertInvitationActive(invite);
  const a=await actor(request);
  if(body.type==='inspect'){
    jar.set('pc-invitation',token,{httpOnly:true,sameSite:'lax',secure:isCloud(),path:'/',maxAge:1800});
    return NextResponse.json({name:invite.name,email:invite.email,department:invite.department,expiresAt:invite.expiresAt,mode:isCloud()?'supabase':'local',signedIn:Boolean(a),accountEmail:a?.email||null,hasLearningSession:Boolean(a&&(!isCloud()||(await accessibleEnrollments(a)).length))});
  }
  if(body.type!=='accept')throw new DomainError('Unknown invitation action.');
  const id=randomUUID();let enrollment;
  if(!isCloud()){
    if(a)throw new DomainError('Sign out of the current workspace before starting this employee’s invitation.',409);
    const sessionToken=randomUUID();
    await localTransaction(d=>{
      const current=Object.values(d.invitations||{}).find(i=>i.tokenHash===hash);assertInvitationActive(current);
      enrollment=createEnrollment(id,randomUUID(),current.name,current.department);
      d.enrollments[id]=enrollment;d.sessions[sessionToken]={role:'learner',enrollmentId:id};
      d.invitations![current.id]={...current,acceptedAt:new Date().toISOString(),enrollmentId:id,revision:current.revision+1};
    });
    jar.set('pc-validation',sessionToken,{httpOnly:true,sameSite:'strict',path:'/',maxAge:60*60*24*30});
  }else{
    if(!a||a.role!=='learner')throw new DomainError('Sign in with the invited employee’s company Microsoft account.',401);
    if(a.email?.toLowerCase()!==invite.email)throw new DomainError('This invitation belongs to a different Microsoft email address.',403);
    if((await accessibleEnrollments(a)).length)throw new DomainError('Your learning record already exists. Open your Learning Hub to continue.',409);
    enrollment=createEnrollment(id,a.userId,invite.name,invite.department);
    const {error}=await adminDb().rpc('accept_learning_invitation',{p_token_hash:hash,p_user_id:a.userId,p_email:a.email.toLowerCase(),p_record:enrollment});
    if(error)throw new DomainError('The invitation was already used, changed, or could not be accepted. Refresh and try again.',409);
  }
  jar.delete('pc-invitation');return NextResponse.json({ok:true});
}catch(e){return NextResponse.json({error:e instanceof DomainError?e.message:'The invitation could not be completed.'},{status:e instanceof DomainError?e.status:500});}}
