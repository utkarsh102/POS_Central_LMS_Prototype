import { DomainError } from './domain.mjs';

export function mailConfiguration(env=process.env){
  const configured=Boolean(env.MICROSOFT_TENANT_ID&&env.MICROSOFT_MAIL_CLIENT_ID&&env.MICROSOFT_MAIL_CLIENT_SECRET&&env.MICROSOFT_MAIL_SENDER);
  let hosted=false;try{const u=new URL(env.APP_URL||'');hosted=u.protocol==='https:'&&!['localhost','127.0.0.1','[::1]'].includes(u.hostname);}catch{}
  return {configured,canSend:configured&&hosted&&env.LMS_MODE==='supabase',sender:env.MICROSOFT_MAIL_SENDER||null,reason:!configured?'Microsoft 365 sending requires administrator setup.':!hosted||env.LMS_MODE!=='supabase'?'Employee invitations need a shared HTTPS site with Microsoft sign-in and Supabase storage. Localhost links only work on this computer.':null};
}
export async function sendMicrosoftInvitation(recipient,message,{env=process.env,fetcher=fetch}={}){
  const config=mailConfiguration(env);if(!config.canSend)throw new DomainError(config.reason,503);
  const body=new URLSearchParams({client_id:env.MICROSOFT_MAIL_CLIENT_ID,client_secret:env.MICROSOFT_MAIL_CLIENT_SECRET,scope:'https://graph.microsoft.com/.default',grant_type:'client_credentials'});
  let auth,response;
  try{
    auth=await fetcher(`https://login.microsoftonline.com/${encodeURIComponent(env.MICROSOFT_TENANT_ID)}/oauth2/v2.0/token`,{method:'POST',body,signal:AbortSignal.timeout(15000)});
    if(!auth.ok)throw new DomainError('Microsoft email authentication failed. Ask the administrator to check the sending application.',502);
    const token=await auth.json();if(!token.access_token)throw new DomainError('Microsoft did not return an email access token.',502);
    response=await fetcher(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(env.MICROSOFT_MAIL_SENDER)}/sendMail`,{method:'POST',headers:{Authorization:`Bearer ${token.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({message:{subject:message.subject,body:{contentType:'Text',content:message.body},toRecipients:[{emailAddress:{address:recipient}}]},saveToSentItems:true}),signal:AbortSignal.timeout(15000)});
  }catch(e){if(e instanceof DomainError)throw e;throw new DomainError('Microsoft did not confirm email acceptance. Check the sender’s Sent Items before trying again.',502);}
  if(response.status!==202)throw new DomainError('Microsoft did not accept this invitation email. Check sender permissions and mailbox configuration.',502);
  // Microsoft Graph's 202 response confirms acceptance, not inbox delivery.
  return {acceptedAt:new Date().toISOString(),requestId:response.headers.get('request-id')||null};
}
