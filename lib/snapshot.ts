import { accessibleEnrollments,isCloud,isConfigured,localTransaction } from './server';
import { getStatus } from './domain.mjs';
import { publicQuiz,prioritizedCatalog,recordings,learningSections,curriculumVersion,sourceUrl,curriculumStructure } from './curriculum.mjs';
import { reviewerRoles } from './reviewer-access.mjs';
import { moduleReviewers,publicReviewers } from './access-directory.mjs';

export async function snapshot(a:any){
  const enrollments=a?await accessibleEnrollments(a):[];
  const access=isCloud()?{reviewerConfigured:Object.fromEntries(reviewerRoles.map(role=>[role,true])),moduleReviewers:moduleReviewers.map(r=>({...r,configured:true}))}:await localTransaction(d=>({reviewerConfigured:Object.fromEntries(reviewerRoles.map(role=>[role,role==='module_trainer'?publicReviewers(d).some(r=>r.configured):Boolean(d.reviewerSecurity?.[role]?.hash)])),moduleReviewers:publicReviewers(d)}));
  return {mode:isCloud()?'supabase':'local',passwordConfigured:isCloud()&&isConfigured(),...access,actor:a?{role:a.role,name:a.name,userId:a.userId,reviewerUntil:a.reviewerUntil,reviewerKey:a.reviewerKey,assignedModuleIds:a.assignedModuleIds}:null,enrollments:enrollments.map(e=>({...e,status:getStatus(e)})),quiz:publicQuiz(),curriculumStructure,catalog:prioritizedCatalog(enrollments[0]?.department||'Sales'),recordings,learningSections,curriculumVersion,sourceUrl};
}
