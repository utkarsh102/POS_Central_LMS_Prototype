import { catalog } from './curriculum.mjs';
import { DomainError } from './domain.mjs';

export const accessRoles=['module_trainer','final_reviewer','admin'];
const key=name=>name.toLowerCase().replace(/[^a-z0-9]+/g,'-');
export const moduleReviewers=[...new Set(catalog.map(m=>m.trainer))].map(name=>({id:key(name),name,moduleIds:catalog.filter(m=>m.trainer===name).map(m=>m.id)}));
export function reviewIdentity(data,role,reviewerKey){
  if(role!=='module_trainer')return data.reviewerSecurity?.[role]||null;
  const person=moduleReviewers.find(r=>r.id===reviewerKey);if(!person)return null;
  const legacy=data.reviewerSecurity?.module_trainer;
  return data.moduleReviewers?.[person.id]||(legacy&&key(legacy.name)===person.id?legacy:null);
}
export function sourceReviewer(id){const reviewer=moduleReviewers.find(r=>r.id===id);if(!reviewer)throw new DomainError('Choose a module reviewer from the ClickUp curriculum.');return reviewer;}
export function publicReviewers(data){return moduleReviewers.map(r=>({...r,configured:Boolean(reviewIdentity(data,'module_trainer',r.id)?.hash)}));}
export function requireModuleAssignment(actor,moduleId){
  if(actor.role==='module_trainer'&&(!Array.isArray(actor.assignedModuleIds)||!actor.assignedModuleIds.includes(moduleId)))throw new DomainError('This module is assigned to a different reviewer in the ClickUp curriculum.',403);
}
