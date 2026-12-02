import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newInvitation,assertInvitationActive,hashInvite,publicInvitation,invitationStatus,invitationEmail,inviteUrl } from '../lib/invitations.mjs';
import { mailConfiguration,sendMicrosoftInvitation } from '../lib/microsoft-mail.mjs';
const now=Date.now(),admin={userId:'admin-1',name:'Admin'},input={name:'Invited Employee',email:'employee@example.com',department:'Support',expiresAt:new Date(now+3600000).toISOString()};

test('personal invitation has a random hashed token and an explicit department and expiry',()=>{
  const a=newInvitation(input,admin,now),b=newInvitation(input,admin,now);assert.notEqual(a.token,b.token);assert.equal(a.record.tokenHash,hashInvite(a.token));assert.equal(a.token.length,43);assert.equal(publicInvitation(a.record).tokenHash,undefined);assert.equal(JSON.stringify(a.record).includes(a.token),false);
  assert.equal(invitationStatus(a.record,now),'Draft');assert.doesNotThrow(()=>assertInvitationActive(a.record,now));
  assert.throws(()=>newInvitation({...input,department:'Unknown'},admin,now));assert.throws(()=>newInvitation({...input,email:'invalid'},admin,now));assert.throws(()=>newInvitation({...input,expiresAt:new Date(now).toISOString()},admin,now));
  const url=inviteUrl('https://learning.example.com',a.token);assert.equal(new URL(url).pathname,'/invite');assert.equal(new URL(url).search,'');assert.match(invitationEmail(a.record,url).body,/Support onboarding/);
});

test('used, expired, revoked, and missing invitations cannot start a journey',()=>{
  const {record}=newInvitation(input,admin,now);
  for(const value of [null,{...record,expiresAt:new Date(now).toISOString()},{...record,acceptedAt:new Date(now).toISOString()},{...record,revokedAt:new Date(now).toISOString()}])assert.throws(()=>assertInvitationActive(value,now),e=>e.status===410);
  assert.equal(invitationStatus({...record,status:'email_accepted'},now),'Email accepted');assert.equal(invitationStatus({...record,acceptedAt:'now'},now),'Accepted');
});

const env={LMS_MODE:'supabase',APP_URL:'https://learning.example.com',MICROSOFT_TENANT_ID:'tenant',MICROSOFT_MAIL_CLIENT_ID:'app',MICROSOFT_MAIL_CLIENT_SECRET:'synthetic-test-secret',MICROSOFT_MAIL_SENDER:'training@example.com'};
test('mail sending is blocked before shared hosting and company mailbox setup',async()=>{
  assert.equal(mailConfiguration({}).canSend,false);assert.equal(mailConfiguration({...env,APP_URL:'http://localhost:3000'}).canSend,false);
  assert.equal(mailConfiguration({...env,LMS_MODE:'local'}).canSend,false);
  await assert.rejects(sendMicrosoftInvitation(input.email,{subject:'Test',body:'Test'},{env:{},fetcher:()=>{throw new Error('Must not send');}}),e=>e.status===503);
});

test('Microsoft mail adapter sends only to the specified employee and records acceptance',async()=>{
  const calls=[];const fetcher=async(url,options)=>{calls.push({url,options});return calls.length===1?new Response(JSON.stringify({access_token:'synthetic-token'}),{status:200}):new Response(null,{status:202,headers:{'request-id':'request-1'}});};
  const result=await sendMicrosoftInvitation(input.email,{subject:'Invitation',body:'Personal learning link'},{env,fetcher});
  assert.equal(calls.length,2);assert.match(calls[0].options.body.toString(),/grant_type=client_credentials/);
  const message=JSON.parse(calls[1].options.body);assert.equal(message.message.toRecipients[0].emailAddress.address,input.email);assert.equal(message.saveToSentItems,true);assert.equal(result.requestId,'request-1');assert.ok(result.acceptedAt);assert.equal(result.delivered,undefined);
});

test('Microsoft rejection and network failures never report successful delivery',async()=>{
  await assert.rejects(sendMicrosoftInvitation(input.email,{subject:'Test',body:'Test'},{env,fetcher:async()=>new Response('private provider error',{status:401})}),e=>e.status===502&&!e.message.includes('private provider'));
  let count=0;await assert.rejects(sendMicrosoftInvitation(input.email,{subject:'Test',body:'Test'},{env,fetcher:async()=>++count===1?new Response(JSON.stringify({access_token:'synthetic-token'})):new Response(null,{status:403})}),e=>e.status===502);
  await assert.rejects(sendMicrosoftInvitation(input.email,{subject:'Test',body:'Test'},{env,fetcher:async()=>{throw new Error('private network detail');}}),e=>e.status===502&&!e.message.includes('private network'));
});
