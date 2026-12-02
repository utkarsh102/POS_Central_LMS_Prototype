import { accessibleEnrollments,adminDb } from './server';
import { catalog } from './curriculum.mjs';
import { DomainError } from './domain.mjs';

// The saved attempt is the notification event. It is persisted atomically with
// the quiz result, so a second notification write cannot be lost or duplicated.
export async function quizNotifications(a:any){
  if(a?.role!=='module_trainer')throw new DomainError('Module trainer access is required.',403);
  const records=await accessibleEnrollments(a);
  const {data:reads,error}=await adminDb().from('quiz_notification_reads').select('attempt_id').eq('reviewer_id',a.userId);
  if(error)throw new DomainError('Notifications could not be loaded.',503);
  const readIds=new Set((reads||[]).map(r=>r.attempt_id));
  return records.flatMap(e=>e.attempts.map((attempt:any,index:number)=>({id:attempt.id,enrollmentId:e.id,learnerName:e.name,moduleName:catalog.find(m=>m.id===e.moduleId)?.title||'Learning module',attemptNumber:index+1,score:attempt.score,passed:attempt.passed,createdAt:attempt.submittedAt,read:readIds.has(attempt.id)}))).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
