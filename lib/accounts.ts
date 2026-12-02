import { adminDb } from './server';
import { replacePassword } from './password-recovery';
import { DomainError,createEnrollment } from './domain.mjs';
import { randomUUID } from 'node:crypto';
import { moduleReviewers } from './access-directory.mjs';
export async function accountDashboard(){
  const db=adminDb();const {data:accounts,error}=await db.from('profiles').select('id,display_name,email_login,department,role,active,source_reviewer_id,registered_at,activated_at,password_reset_requested_at,password_change_required').order('registered_at',{ascending:false});
  if(error)throw new DomainError('Accounts could not be loaded.',503);
  const {data:assignments,error:assignmentError}=await db.from('reviewer_assignments').select('reviewer_id,learner_id,kind');
  if(assignmentError)throw new DomainError('Reviewer assignments could not be loaded.',503);
  return {accounts,assignments,moduleReviewers};
}
export async function manageAccount(body:any,a:any){
  if(!['account-activate','account-deactivate','account-reset-password'].includes(body.type))throw new DomainError('Invitations are not enabled. Use account activation.');
  if(body.id===a.userId)throw new DomainError('Your own Super Admin access cannot be changed here.',403);
  const db=adminDb();const {data:p,error}=await db.from('profiles').select('*').eq('id',body.id).single();
  if(error||!p)throw new DomainError('Account not found.',404);
  if(p.role==='admin')throw new DomainError('Super Admin accounts cannot be changed here.',403);
  if(body.type==='account-reset-password'){
    if(!p.active)throw new DomainError('Activate this account before resetting its password.');
    await replacePassword(p,body.password,body.confirmPassword,true);return;
  }
  if(body.type==='account-deactivate'){
    const {error}=await db.from('profiles').update({active:false}).eq('id',p.id);if(error)throw new DomainError('Account could not be deactivated.',503);return;
  }
  if(body.type!=='account-activate')throw new DomainError('Invitations are not enabled. Use account activation.');
  if(!['learner','module_trainer','final_reviewer'].includes(body.role))throw new DomainError('Choose a valid account role.');
  if(body.role==='module_trainer'&&!moduleReviewers.some(r=>r.id===body.reviewerKey))throw new DomainError('Choose the matching ClickUp module reviewer.');
  if(body.role==='final_reviewer'&&(!Array.isArray(body.learnerIds)||body.learnerIds.some((id:any)=>typeof id!=='string')))throw new DomainError('Choose the learners for final review.');
  const record=body.role==='learner'?createEnrollment(randomUUID(),p.id,p.display_name,p.department):null;
  const {error:activationError}=await db.rpc('activate_learning_account',{p_admin_id:a.userId,p_user_id:p.id,p_role:body.role,p_reviewer_key:body.role==='module_trainer'?body.reviewerKey:null,p_learner_ids:body.role==='final_reviewer'?body.learnerIds:[],p_record:record});
  if(activationError)throw new DomainError('Account could not be activated. Check its department, reviewer mapping, and learner assignments.',409);
}
