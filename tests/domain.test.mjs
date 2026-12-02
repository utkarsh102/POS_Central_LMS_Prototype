import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEnrollment,applyAction,readyForReview,archiveMarkdown } from '../lib/domain.mjs';
import { prioritizedCatalog,quiz } from '../lib/curriculum.mjs';
const learner={role:'learner',userId:'learner-1',name:'Validation learner'};
const trainer={role:'module_trainer',userId:'trainer-1',name:'Module trainer'};
const reviewer={role:'final_reviewer',userId:'reviewer-1',name:'Final reviewer'};
function ready(){let e=createEnrollment('test','learner-1','Validation learner','Sales');for(const recordingId of ['label-training','boardroom-training'])e=applyAction(e,{type:'watch',recordingId},learner);return applyAction(e,{type:'read'},learner);}
test('exactly 75% passes; 62.5% does not',()=>{const answers=quiz.map(q=>q.correct);answers[6]=(answers[6]+1)%4;answers[7]=(answers[7]+1)%4;let e=applyAction(ready(),{type:'quiz',answers},learner);assert.equal(e.attempts[0].score,75);assert.equal(e.attempts[0].passed,true);answers[5]=(answers[5]+1)%4;e=applyAction(ready(),{type:'quiz',answers},learner);assert.equal(e.attempts[0].passed,false);});
test('cannot skip learning, approve early, or impersonate trainer',()=>{const e=createEnrollment('test','learner-1','Validation learner','Sales');assert.throws(()=>applyAction(e,{type:'quiz',answers:quiz.map(q=>q.correct)},learner));assert.throws(()=>applyAction(e,{type:'final-review',decision:'approve',comment:'Verified'},reviewer));assert.throws(()=>applyAction(e,{type:'module-review',decision:'approve',comment:'Verified'},learner));assert.throws(()=>applyAction(e,{type:'read'},{...learner,userId:'other'}));assert.throws(()=>archiveMarkdown(e));});
test('full workflow, lock after verification, final export scoped to one module',()=>{let e=applyAction(ready(),{type:'quiz',answers:quiz.map(q=>q.correct)},learner);assert.equal(readyForReview(e),true);e=applyAction(e,{type:'request-review'},learner);e=applyAction(e,{type:'module-review',decision:'approve',comment:'Evidence reviewed'},trainer);assert.throws(()=>applyAction(e,{type:'notes',notes:'changed'},learner));e=applyAction(e,{type:'final-review',decision:'approve',comment:'Validation verified'},reviewer);assert.match(archiveMarkdown(e),/not confirmation of all 51/);assert.throws(()=>applyAction(e,{type:'final-review',decision:'approve',comment:'Again'},reviewer));});
test('requested changes preserve attempts and allow resubmission',()=>{let e=applyAction(ready(),{type:'quiz',answers:quiz.map(q=>q.correct)},learner);e=applyAction(e,{type:'request-review'},learner);e=applyAction(e,{type:'module-review',decision:'return',comment:'Explain connection choices'},trainer);e=applyAction(e,{type:'notes',notes:'USB and network connection notes'},learner);e=applyAction(e,{type:'request-review'},learner);assert.equal(e.attempts.length,1);assert.equal(e.moduleReview,null);});
test('all four department orders retain all 51 activities and stable IDs',()=>{const sets=['Sales','Operations','Finance','Support'].map(d=>prioritizedCatalog(d));assert.ok(sets.every(s=>s.length===51));assert.deepEqual(sets[0].map(m=>m.id).sort(),sets[2].map(m=>m.id).sort());assert.notDeepEqual(sets[0].map(m=>m.id),sets[2].map(m=>m.id));});

test('review roles have separate permissions and retain both reviewer identities',()=>{
  let e=applyAction(ready(),{type:'quiz',answers:quiz.map(q=>q.correct)},learner);
  e=applyAction(e,{type:'request-review'},learner);
  assert.throws(()=>applyAction(e,{type:'module-review',decision:'approve',comment:'Reviewed'},reviewer),/correct review role/);
  assert.throws(()=>applyAction(e,{type:'module-review',decision:'approve',comment:'Reviewed'},{...trainer,assignedLearnerId:'another-learner'}),/not assigned/);
  e=applyAction(e,{type:'module-review',decision:'approve',comment:'Reviewed'},trainer);
  assert.throws(()=>applyAction(e,{type:'final-review',decision:'approve',comment:'Reviewed'},trainer),/correct review role/);
  e=applyAction(e,{type:'final-review',decision:'approve',comment:'Reviewed'},reviewer);
  assert.equal(e.moduleReview.reviewerId,trainer.userId);assert.equal(e.finalReview.reviewerId,reviewer.userId);
});
