import { NextResponse } from 'next/server';
import { actor,guardLocal,guardOrigin,isCloud,localTransaction } from '../../../lib/server';
import { DomainError } from '../../../lib/domain.mjs';
import { moduleReviewers,publicReviewers } from '../../../lib/access-directory.mjs';
import { catalog } from '../../../lib/curriculum.mjs';
import { invitations,saveInvitation } from '../../../lib/invitation-store';
import { newInvitation,publicInvitation,assertInvitationActive,inviteUrl,invitationEmail } from '../../../lib/invitations.mjs';
import { mailConfiguration,sendMicrosoftInvitation } from '../../../lib/microsoft-mail.mjs';
import { accountDashboard,manageAccount } from '../../../lib/accounts';
export const runtime='nodejs';export const dynamic='force-dynamic';
function failure(e:unknown){return NextResponse.json({error:e instanceof DomainError?e.message:'The admin action could not be completed.'},{status:e instanceof DomainError?e.status:500});}
async function requireAdmin(request:Request){const a=await actor(request);if(a?.role!=='admin')throw new DomainError('Verified Admin access is required.',403);return a;}
async function dashboard(){if(isCloud())return accountDashboard();return {invitations:(await invitations()).map(publicInvitation).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),reviewers:await localTransaction(d=>publicReviewers(d)),catalog,mail:mailConfiguration()};}
export async function GET(request:Request){try{guardLocal(request);await requireAdmin(request);return NextResponse.json(await dashboard());}catch(e){return failure(e);}}
export async function POST(request:Request){try{
  guardLocal(request);guardOrigin(request);const a=await requireAdmin(request);const body=await request.json();
  if(isCloud()){await manageAccount(body,a);return NextResponse.json(await dashboard());}
  if(body.type==='invite-create'){
    const {token,record}=newInvitation(body,a);await saveInvitation(record);
    const url=new URL(request.url),origin=`${url.protocol}//${request.headers.get('host')||url.host}`;
    return NextResponse.json({...await dashboard(),previewUrl:!isCloud()?inviteUrl(origin,token):null,createdId:record.id});
  }
  const record=(await invitations()).find(i=>i.id===body.id);if(!record)throw new DomainError('Invitation not found.',404);
  if(body.revision!==record.revision)throw new DomainError('This invitation changed. Refresh and try again.',409);
  if(body.type==='invite-revoke'){
    if(record.acceptedAt)throw new DomainError('An accepted invitation cannot be revoked. The learning record is retained.',409);
    if(record.revokedAt)throw new DomainError('This invitation is already revoked.',409);
    await saveInvitation({...record,revokedAt:new Date().toISOString(),revision:record.revision+1},record.revision);return NextResponse.json(await dashboard());
  }
  if(body.type!=='invite-send')throw new DomainError('Unknown admin action.');
  const config=mailConfiguration();if(!config.canSend)throw new DomainError(config.reason,503);
  assertInvitationActive(record);if(record.status==='sending')throw new DomainError('This invitation is already being sent. Refresh its status before trying again.',409);
  const {token,record:fresh}=newInvitation(record,a);
  const sending={...record,tokenHash:fresh.tokenHash,status:'sending',emailAcceptedAt:null,revision:record.revision+1};await saveInvitation(sending,record.revision);
  try{
    const result=await sendMicrosoftInvitation(record.email,invitationEmail(record,inviteUrl(process.env.APP_URL,token)));
    await saveInvitation({...sending,status:'email_accepted',emailAcceptedAt:result.acceptedAt,requestId:result.requestId,revision:sending.revision+1},sending.revision);
  }catch(e){
    // Do not overwrite a concurrent revocation or acceptance with a mail result.
    try{await saveInvitation({...sending,status:'email_failed',revision:sending.revision+1},sending.revision);}catch{}
    throw e;
  }
  return NextResponse.json(await dashboard());
}catch(e){return failure(e);}}
