import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { createReviewerAccess,verifyReviewerAccess,hasReviewerAccess,leaveReviewerAccess,reviewerSessionMs,reviewerLockMs } from '../lib/reviewer-access.mjs';
const pin=()=>String(randomInt(0,1000000)).padStart(6,'0');

test('PIN setup validates input and stores distinct salted hashes',async()=>{
  const secret=pin();
  await assert.rejects(createReviewerAccess('A',secret,secret));
  await assert.rejects(createReviewerAccess('Reviewer','short','short'));
  await assert.rejects(createReviewerAccess('Reviewer',secret,'different'));
  const a=await createReviewerAccess(' Reviewer ',secret,secret),b=await createReviewerAccess('Reviewer',secret,secret);
  assert.equal(a.name,'Reviewer');assert.notEqual(a.hash,b.hash);assert.notEqual(a.salt,b.salt);assert.notEqual(a.hash,secret);assert.equal(a.pin,undefined);
  assert.equal((await verifyReviewerAccess(a,secret)).ok,true);
  assert.equal((await verifyReviewerAccess(undefined,secret)).status,409);
});

test('five wrong PIN attempts lock access; correct PIN works after cooldown',async()=>{
  const secret=pin(),wrong=secret==='000000'?'111111':'000000';
  const security=await createReviewerAccess('Reviewer',secret,secret),now=1000000;
  for(let i=0;i<4;i++)assert.equal((await verifyReviewerAccess(security,wrong,now)).status,403);
  assert.equal((await verifyReviewerAccess(security,wrong,now)).status,429);
  assert.equal(security.attempts,5);assert.equal(security.lockedUntil,now+reviewerLockMs);
  assert.equal((await verifyReviewerAccess(security,secret,now+1)).status,429);
  assert.equal((await verifyReviewerAccess(security,secret,now+reviewerLockMs)).ok,true);
  assert.equal(security.attempts,0);assert.equal(security.lockedUntil,0);
  assert.equal((await verifyReviewerAccess(security,undefined,now)).status,403);
});

test('reviewer session expires and locks when returning to learner mode',()=>{
  const security={id:'configured-reviewer'},now=1000000;
  const session={role:'module_trainer',reviewerId:security.id,reviewerUntil:now+reviewerSessionMs};
  assert.equal(hasReviewerAccess(session,security,now),true);
  assert.equal(hasReviewerAccess(session,security,now+reviewerSessionMs),false);
  assert.equal(hasReviewerAccess(session,{id:'other-reviewer'},now),false);
  assert.equal(hasReviewerAccess({...session,role:'reviewer'},security,now),false);
  leaveReviewerAccess(session);assert.equal(session.role,'learner');assert.equal(session.reviewerUntil,undefined);assert.equal(hasReviewerAccess(session,security,now),false);
});
