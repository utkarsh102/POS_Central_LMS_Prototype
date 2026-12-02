import { adminDb,isCloud,localTransaction } from './server';
import { DomainError } from './domain.mjs';

export async function invitations(){
  if(!isCloud())return localTransaction(d=>Object.values(d.invitations||{}));
  const {data,error}=await adminDb().from('learning_invitations').select('record').order('created_at',{ascending:false});
  if(error)throw new DomainError('Invitations could not be loaded. Apply the invitation database migration.',503);
  return (data||[]).map(r=>r.record);
}
export async function findInvitation(hash:string){
  if(!isCloud())return localTransaction(d=>Object.values(d.invitations||{}).find(i=>i.tokenHash===hash)||null);
  const {data,error}=await adminDb().from('learning_invitations').select('record').eq('token_hash',hash).maybeSingle();
  if(error)throw new DomainError('The invitation could not be loaded.',503);return data?.record||null;
}
export async function saveInvitation(record:any,expectedRevision?:number){
  if(!isCloud())return localTransaction(d=>{
    d.invitations||={};const old=d.invitations[record.id];
    if(expectedRevision!==undefined&&(!old||old.revision!==expectedRevision))throw new DomainError('This invitation changed. Refresh and try again.',409);
    if(expectedRevision===undefined&&old)throw new DomainError('This invitation already exists.',409);
    d.invitations[record.id]=record;
  });
  const row={id:record.id,token_hash:record.tokenHash,email:record.email,record,revision:record.revision};
  const db=adminDb();
  if(expectedRevision===undefined){const {error}=await db.from('learning_invitations').insert(row);if(error)throw new DomainError('The invitation could not be saved.',409);}
  else{const {data,error}=await db.from('learning_invitations').update(row).eq('id',record.id).eq('revision',expectedRevision).select('id');if(error||!data?.length)throw new DomainError('This invitation changed. Refresh and try again.',409);}
}
