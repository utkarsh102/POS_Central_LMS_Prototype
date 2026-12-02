import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog,curriculumStructure,prioritizedCatalog,moduleId } from '../lib/curriculum.mjs';
import { moduleReviewers,requireModuleAssignment,publicReviewers } from '../lib/access-directory.mjs';

test('all source headings and activities remain in their ClickUp hierarchy',()=>{
  assert.deepEqual(curriculumStructure.map(s=>s.subsections),[['Technology Stack','Business Overview','Your Role','Other'],['System Training','Process Training'],['Hardware','Software','Payments','Services','Industry']]);
  assert.equal(catalog.length,51);assert.equal(new Set(catalog.map(m=>m.id)).size,51);
  assert.deepEqual(curriculumStructure.map(s=>catalog.filter(m=>m.section===s.section).length),[15,10,26]);
  for(const m of catalog){const section=curriculumStructure.find(s=>s.id===m.sectionId);assert.ok(section);if(m.subsection)assert.ok(section.subsections.includes(m.subsection));}
  assert.deepEqual(catalog.filter(m=>!m.subsection).map(m=>m.title),['Introduction Email','Team Onboarding','Offer Overview']);
  for(const department of ['Sales','Operations','Finance','Support'])assert.equal(prioritizedCatalog(department).find(m=>m.id===moduleId).subsection,'Hardware');
});

test('every activity has exactly its named ClickUp reviewer; unrelated reviewers are denied',()=>{
  assert.equal(moduleReviewers.length,8);
  for(const m of catalog){const owners=moduleReviewers.filter(r=>r.moduleIds.includes(m.id));assert.equal(owners.length,1);assert.equal(owners[0].name,m.trainer);}
  const tripti=moduleReviewers.find(r=>r.name==='Tripti Mandal'),akash=moduleReviewers.find(r=>r.name==='Akash Khare');
  assert.doesNotThrow(()=>requireModuleAssignment({role:'module_trainer',assignedModuleIds:tripti.moduleIds},moduleId));
  assert.throws(()=>requireModuleAssignment({role:'module_trainer',assignedModuleIds:akash.moduleIds},moduleId),e=>e.status===403);
  assert.throws(()=>requireModuleAssignment({role:'module_trainer'},moduleId),e=>e.status===403);
  assert.ok(publicReviewers({}).every(r=>r.configured===false));
});
