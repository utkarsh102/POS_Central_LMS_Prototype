import { quiz, departments, moduleId, curriculumVersion } from './curriculum.mjs';
export class DomainError extends Error { constructor(message, status=400) { super(message); this.status=status; } }
export function createEnrollment(id,userId,name,department) {
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) throw new DomainError('Enter a name between 2 and 80 characters.');
  if (!departments.includes(department)) throw new DomainError('Choose one of the four departments.');
  return { id,userId,name:name.trim(),department,moduleId,curriculumVersion,createdAt:new Date().toISOString(),watched:[],read:false,notes:'',attempts:[],reviewRequestedAt:null,moduleReview:null,finalReview:null,history:[],revision:0 };
}
export function hasPassed(e) { return e.attempts.some(a=>a.passed); }
export function readyForReview(e) { return e.watched.includes('label-training') && e.watched.includes('boardroom-training') && e.read && hasPassed(e); }
export function getStatus(e) { if(e.finalReview?.decision==='approve')return 'Validation approved'; if(e.moduleReview?.decision==='approve')return 'Final review pending'; if(e.reviewRequestedAt && e.moduleReview?.decision!=='return')return 'Module review pending'; if(e.moduleReview?.decision==='return'||e.finalReview?.decision==='return')return 'Changes requested'; if(readyForReview(e))return 'Ready for review'; return 'In progress'; }
export function applyAction(enrollment,action,actor) {
  const e=structuredClone(enrollment); const now=new Date().toISOString();
  const learnerActions=['watch','read','notes','quiz','request-review'];
  if(learnerActions.includes(action.type)) {
    if(actor.role!=='learner'||actor.userId!==e.userId)throw new DomainError('Only the assigned learner can change this learning record.',403);
    if(e.moduleReview?.decision==='approve'||e.finalReview?.decision==='approve')throw new DomainError('This learning record is locked after verification.',409);
  }
  if(action.type==='watch') {if(!['label-training','boardroom-training'].includes(action.recordingId))throw new DomainError('Unknown recording.'); if(!e.watched.includes(action.recordingId))e.watched.push(action.recordingId);}
  else if(action.type==='read')e.read=true;
  else if(action.type==='notes') {if(typeof action.notes!=='string'||action.notes.length>5000)throw new DomainError('Notes must be 5,000 characters or fewer.'); e.notes=action.notes;}
  else if(action.type==='quiz') {
    if(!e.read||e.watched.length!==2)throw new DomainError('Confirm both recordings and the lesson before taking the quiz.',409);
    if(!Array.isArray(action.answers)||action.answers.length!==quiz.length||action.answers.some(a=>!Number.isInteger(a)||a<0||a>3))throw new DomainError('Answer all eight questions before submitting.');
    const correct=quiz.reduce((n,q,i)=>n+(action.answers[i]===q.correct?1:0),0);
    e.attempts.push({id:crypto.randomUUID(),submittedAt:now,answers:action.answers,correct,total:quiz.length,score:correct/quiz.length*100,passed:correct*100>=75*quiz.length,quizVersion:'label-validation-1'});
    if(e.moduleReview?.decision==='return'){e.moduleReview=null; e.reviewRequestedAt=null;}
  }
  else if(action.type==='request-review') {
    if(!readyForReview(e))throw new DomainError('Complete the recordings, lesson, and a passing quiz first.',409);
    if(e.moduleReview?.decision==='return'){e.moduleReview=null;e.finalReview=null;}
    e.reviewRequestedAt=now;
  }
  else if(action.type==='module-review'||action.type==='final-review') {
    const moduleReview=action.type==='module-review';
    const requiredRole=moduleReview?'module_trainer':'final_reviewer';
    if(actor.role!==requiredRole&&actor.role!=='admin')throw new DomainError('Verified access to the correct review role is required for this action.',403);
    if(actor.assignedLearnerId&&actor.assignedLearnerId!==e.userId)throw new DomainError('This learner is not assigned to you.',403);
    if(!['approve','return'].includes(action.decision))throw new DomainError('Choose approve or request changes.');
    if(typeof action.comment!=='string'||action.comment.trim().length<3||action.comment.length>2000)throw new DomainError('Add a review comment between 3 and 2,000 characters.');
    if(e.finalReview?.decision==='approve')throw new DomainError('Final approval has already been recorded.',409);
    if(moduleReview && (!e.reviewRequestedAt||!readyForReview(e)))throw new DomainError('The learner must submit a completed module for review.',409);
    if(moduleReview && e.moduleReview?.decision==='approve')throw new DomainError('The module is already verified.',409);
    if(!moduleReview && e.moduleReview?.decision!=='approve')throw new DomainError('Module verification is required before final approval.',409);
    const review={decision:action.decision,comment:action.comment.trim(),reviewer:actor.name,reviewerId:actor.userId,reviewedAt:now};
    e[moduleReview?'moduleReview':'finalReview']=review;
    if(!moduleReview && action.decision==='return'){e.moduleReview=null;e.reviewRequestedAt=null;}
  }
  else throw new DomainError('Unknown action.');
  e.revision++;e.history.push({type:action.type,at:now,actor:actor.name,decision:action.decision||null});return e;
}
export function archiveMarkdown(e) {
  if(e.finalReview?.decision!=='approve')throw new DomainError('Final approval is required before exporting a completed record.',409);
  const safe=v=>String(v||'').replace(/[\r\n|]/g,' ');
  const best=Math.max(0,...e.attempts.map(a=>a.score));
  return `# ${safe(e.name)} — onboarding validation record\n\n> Validation scope: Label & Mobile Printers only. This is not confirmation of all 51 onboarding activities.\n\n- Department: ${safe(e.department)}\n- Curriculum version: ${e.curriculumVersion}\n- Started: ${e.createdAt}\n- Approved: ${e.finalReview.reviewedAt}\n- Record ID: ${e.id}\n\n| Activity | Trainer | Recordings confirmed | Lesson confirmed | Best quiz score | Module verified | Final approval |\n| --- | --- | --- | --- | --- | --- | --- |\n| Label & Mobile Printers | Tripti Mandal | ${e.watched.length}/2 | ${e.read?'Yes':'No'} | ${best}% | ${safe(e.moduleReview.reviewer)} | ${safe(e.finalReview.reviewer)} |\n\n## Module review\n${safe(e.moduleReview.comment)}\n\n## Final review\n${safe(e.finalReview.comment)}\n\n## Quiz attempts\n${e.attempts.map((a,i)=>`- Attempt ${i+1}: ${a.correct}/${a.total}, ${a.score}%, ${a.passed?'passed':'not passed'}, ${a.submittedAt}`).join('\n')}\n\n## Learning notes\n${safe(e.notes)||'No notes recorded.'}\n\nVideo confirmations are self-reported. Local reviewers use individual PIN access, which does not verify a Microsoft identity. Earlier demonstration reviews retain their original attribution. This file has not been sent to ClickUp.\n`;
}
