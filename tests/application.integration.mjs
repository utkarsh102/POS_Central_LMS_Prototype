// Production API checks with disposable data. Never configures a real PIN or sends real email.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomInt,randomUUID } from 'node:crypto';
import { mkdir,readFile,writeFile,rm } from 'node:fs/promises';
import path from 'node:path';
import { quiz } from '../lib/curriculum.mjs';
const root=path.resolve('.local-data'),dir=path.join(root,`application-test-${randomUUID()}`),file=path.join(dir,'validation.json'),base='http://127.0.0.1:3001';
assert.ok(dir.startsWith(root+path.sep));await mkdir(dir,{recursive:true});
const seed=randomInt(0,1000000),pin=n=>String((seed+n)%1000000).padStart(6,'0');let logs='';
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3001'],{env:{...process.env,LMS_MODE:'local',LMS_DATA_DIR:path.relative(process.cwd(),dir),MICROSOFT_MAIL_CLIENT_ID:'',MICROSOFT_MAIL_CLIENT_SECRET:'',MICROSOFT_MAIL_SENDER:''},windowsHide:true,stdio:['ignore','pipe','pipe']});
child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
function client(){const jar=new Map();return {snapshot:null,async request(body,status=200,route='/api/validation'){
  const r=await fetch(base+route,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json',Origin:base}:{}),Cookie:[...jar].map(([k,v])=>`${k}=${v}`).join('; ')},...(body?{body:JSON.stringify(body)}:{})});
  for(const c of r.headers.getSetCookie()){const pair=c.split(';')[0],i=pair.indexOf('='),name=pair.slice(0,i),value=pair.slice(i+1);if(value)jar.set(name,value);else jar.delete(name);}
  const result=await r.json();if(status!==null)assert.equal(r.status,status,`${route}: ${result.error||'Unexpected response'}`);
  if(r.ok&&Object.hasOwn(result,'actor')){this.snapshot=result;assert.equal(result.reviewerSecurity,undefined);assert.equal(result.actor?.token,undefined);assert.equal(result.hash,undefined);assert.equal(result.salt,undefined);}
  return {data:result,status:r.status};
}};}
const learner=client(),admin=client(),tripti=client(),akash=client(),final=client();
async function moduleAction(c,body,status=200){const e=learner.snapshot.enrollments[0];const result=await c.request({enrollmentId:e.id,revision:e.revision,...body},status);if(result.status===200)await learner.request();return result;}
const setup=(role,secret,reviewerKey,reviewerName)=>({type:'setup-reviewer',role,pin:secret,pinConfirmation:secret,reviewerKey,reviewerName});
try{
  let ready=false;for(let i=0;i<120;i++){if(child.exitCode!==null)throw new Error('Test server exited');try{if((await fetch(base)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}assert.ok(ready,'Test server did not start');
  await admin.request(undefined,403,'/api/admin');await learner.request({type:'enroll',name:'Isolated learner',department:'Sales'});
  assert.equal(learner.snapshot.catalog.length,51);assert.equal(learner.snapshot.moduleReviewers.length,8);
  await admin.request(setup('admin',pin(0),undefined,'Test Admin'));await admin.request({type:'persona',role:'admin',pin:pin(0)});assert.equal(admin.snapshot.actor.role,'admin');assert.equal(admin.snapshot.enrollments.length,1);
  await tripti.request({type:'persona',role:'module_trainer',reviewerKey:'tripti-mandal',pin:pin(1)},409);
  await tripti.request({...setup('module_trainer',pin(1),'tripti-mandal','Spoofed name'),pinConfirmation:pin(2)},400);
  await tripti.request(setup('module_trainer',pin(1),'tripti-mandal','Spoofed name'));await tripti.request(setup('module_trainer',pin(1),'tripti-mandal'),409);
  await akash.request(setup('module_trainer',pin(0),'akash-khare'),400);await akash.request(setup('module_trainer',pin(2),'akash-khare'));await final.request(setup('final_reviewer',pin(3),undefined,'Final Reviewer'));
  await tripti.request({type:'persona',role:'module_trainer',reviewerKey:'tripti-mandal',pin:pin(2)},403);
  await tripti.request({type:'persona',role:'module_trainer',reviewerKey:'tripti-mandal',pin:pin(1)});assert.equal(tripti.snapshot.actor.name,'Tripti Mandal');
  await akash.request({type:'persona',role:'module_trainer',reviewerKey:'akash-khare',pin:pin(2)});assert.equal(akash.snapshot.enrollments.length,0);
  await moduleAction(akash,{type:'module-review',decision:'approve',comment:'Unassigned module'},403);await tripti.request(undefined,403,'/api/admin');
  for(const recordingId of ['label-training','boardroom-training'])await moduleAction(learner,{type:'watch',recordingId});
  await moduleAction(learner,{type:'read'});await moduleAction(learner,{type:'quiz',answers:quiz.map(q=>q.correct)});await moduleAction(learner,{type:'request-review'});
  await moduleAction(learner,{type:'module-review',decision:'approve',comment:'Learner bypass'},403);
  await moduleAction(tripti,{type:'final-review',decision:'approve',comment:'Wrong role'},403);await moduleAction(tripti,{type:'module-review',decision:'approve',comment:'Module checked'});
  await final.request({type:'persona',role:'final_reviewer',pin:pin(1)},403);await final.request({type:'persona',role:'final_reviewer',pin:pin(3)});
  await moduleAction(final,{type:'module-review',decision:'approve',comment:'Wrong role'},403);await moduleAction(final,{type:'final-review',decision:'approve',comment:'Final checked'});
  const completed=learner.snapshot.enrollments[0];assert.equal(completed.moduleReview.reviewer,'Tripti Mandal');assert.equal(completed.finalReview.reviewer,'Final Reviewer');assert.notEqual(completed.moduleReview.reviewerId,completed.finalReview.reviewerId);
  await moduleAction(final,{type:'export'});
  const input={type:'invite-create',name:'Invited Employee',email:'invited@example.com',department:'Support',expiresAt:new Date(Date.now()+3600000).toISOString()};
  await learner.request(input,403,'/api/admin');
  const created=(await admin.request(input,200,'/api/admin')).data,invite=created.invitations[0],token=new URL(created.previewUrl).hash.slice(1);assert.equal(new URL(created.previewUrl).origin,base);assert.equal(invite.tokenHash,undefined);assert.equal(created.mail.canSend,false);
  await admin.request({type:'invite-send',id:invite.id,revision:invite.revision},503,'/api/admin');
  const employee=client();await employee.request({type:'inspect',token},200,'/api/invitations');await employee.request({type:'accept'},200,'/api/invitations');await employee.request();assert.equal(employee.snapshot.actor.name,input.name);assert.equal(employee.snapshot.enrollments[0].department,'Support');
  await client().request({type:'inspect',token},410,'/api/invitations');
  const other=(await admin.request({...input,email:'revoked@example.com'},200,'/api/admin')).data,revoked=other.invitations.find(i=>i.id===other.createdId),otherToken=new URL(other.previewUrl).hash.slice(1);
  await admin.request({type:'invite-revoke',id:revoked.id,revision:revoked.revision},200,'/api/admin');await client().request({type:'inspect',token:otherToken},410,'/api/invitations');
  const concurrent=(await admin.request({...input,email:'race@example.com'},200,'/api/admin')).data,raceToken=new URL(concurrent.previewUrl).hash.slice(1),first=client(),second=client();
  await first.request({type:'inspect',token:raceToken},200,'/api/invitations');await second.request({type:'inspect',token:raceToken},200,'/api/invitations');
  const race=await Promise.all([first.request({type:'accept'},null,'/api/invitations'),second.request({type:'accept'},null,'/api/invitations')]);assert.deepEqual(race.map(r=>r.status).sort(),[200,410]);
  const expired=(await admin.request({...input,email:'expired@example.com'},200,'/api/admin')).data,expiredToken=new URL(expired.previewUrl).hash.slice(1);
  let expiredDisk=JSON.parse(await readFile(file,'utf8'));expiredDisk.invitations[expired.createdId].expiresAt=new Date(Date.now()-1).toISOString();await writeFile(file,JSON.stringify(expiredDisk));await client().request({type:'inspect',token:expiredToken},410,'/api/invitations');
  await learner.request({type:'persona',role:'module_trainer',reviewerKey:'tripti-mandal',pin:pin(1)});await learner.request({type:'persona',role:'learner'});await moduleAction(learner,{type:'module-review',decision:'approve',comment:'Locked bypass'},403);
  let disk=JSON.parse(await readFile(file,'utf8'));for(const session of Object.values(disk.sessions))if(session.role==='admin')session.reviewerUntil=Date.now()-1;await writeFile(file,JSON.stringify(disk));await admin.request(undefined,403,'/api/admin');
  await admin.request({type:'persona',role:'admin',pin:pin(0)});
  for(let i=0;i<4;i++)await client().request({type:'persona',role:'module_trainer',reviewerKey:'tripti-mandal',pin:pin(9)},403);
  await client().request({type:'persona',role:'module_trainer',reviewerKey:'tripti-mandal',pin:pin(9)},429);await client().request({type:'persona',role:'module_trainer',reviewerKey:'tripti-mandal',pin:pin(1)},429);
  await akash.request({type:'persona',role:'module_trainer',reviewerKey:'akash-khare',pin:pin(2)});assert.equal(akash.snapshot.actor.name,'Akash Khare');
  disk=JSON.parse(await readFile(file,'utf8'));assert.equal(disk.moduleReviewers['tripti-mandal'].attempts,5);assert.equal(disk.moduleReviewers['akash-khare'].attempts,0);assert.equal(disk.moduleReviewers['tripti-mandal'].pin,undefined);
  console.log('Application API checks passed: individual source reviewers, module isolation, both approvals, Admin PIN, invitations, single-use concurrency, revocation, expiry, independent PIN lockout, and blocked unconfigured email. No real email was sent.');
}catch(error){console.error(logs);throw error;}finally{child.kill();await new Promise(resolve=>child.exitCode!==null?resolve():child.once('exit',resolve));if(dir.startsWith(root+path.sep))await rm(dir,{recursive:true,force:true});}
