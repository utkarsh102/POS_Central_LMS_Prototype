import {NextResponse} from 'next/server';
import {actor,adminDb,guardLocal,guardOrigin,isCloud} from '../../../lib/server';
import {quizNotifications} from '../../../lib/quiz-notifications';
import {DomainError} from '../../../lib/domain.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
function fail(e:unknown){return NextResponse.json({error:e instanceof DomainError?e.message:'Notifications are unavailable.'},{status:e instanceof DomainError?e.status:500});}
async function trainer(request:Request){guardLocal(request);if(!isCloud())throw new DomainError('Notifications require database mode.',503);const a=await actor(request);if(a?.role!=='module_trainer')throw new DomainError('Module trainer access is required.',403);return a;}
export async function GET(request:Request){try{return NextResponse.json({notifications:await quizNotifications(await trainer(request))});}catch(e){return fail(e);}}
export async function POST(request:Request){try{guardOrigin(request);const a=await trainer(request),body=await request.json();if(body.type!=='mark-read')throw new DomainError('Unknown notification action.');const items=await quizNotifications(a),item=items.find(n=>n.id===body.id);if(!item)throw new DomainError('This notification is not assigned to you.',403);const {error}=await adminDb().from('quiz_notification_reads').upsert({reviewer_id:a.userId,enrollment_id:item.enrollmentId,attempt_id:item.id},{onConflict:'reviewer_id,attempt_id'});if(error)throw new DomainError('Notification could not be updated.',503);return NextResponse.json({ok:true});}catch(e){return fail(e);}}
