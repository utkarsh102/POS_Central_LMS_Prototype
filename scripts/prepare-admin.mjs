// Run locally: node --env-file=.env.local scripts/prepare-admin.mjs email
// Passwords are chosen privately in the setup page; this script never prints one.
import { createClient } from '@supabase/supabase-js';
import { randomBytes,createHash } from 'node:crypto';
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import path from 'node:path';
import { loginEmail } from '../lib/password-auth.mjs';
const email=loginEmail(process.argv[2]),base=new URL(process.env.APP_URL);
if(!['localhost','127.0.0.1'].includes(base.hostname))throw new Error('Initial setup must run on localhost.');
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const {data:admins,error:adminError}=await db.from('profiles').select('id').eq('role','admin').eq('active',true);if(adminError)throw new Error('Database unavailable');if(admins.length)throw new Error('An active Super Admin already exists.');
let {data:profile,error}=await db.from('profiles').select('id,role,active').eq('email_login',email).maybeSingle();if(error)throw new Error('Account lookup failed');
if(profile&&profile.role!=='admin')throw new Error('This email already belongs to a registered account. Review it before granting administration.');
if(!profile){const {data,error}=await db.auth.admin.createUser({email,password:randomBytes(48).toString('base64url'),email_confirm:true,user_metadata:{full_name:process.argv[3]||'POS Central Operations'}});if(error)throw new Error('Admin account could not be prepared');profile={id:data.user.id,role:'learner',active:false};}
const {error:updateError}=await db.from('profiles').update({role:'admin',active:false}).eq('id',profile.id);if(updateError)throw new Error('Admin role could not be prepared');
const token=randomBytes(32).toString('base64url');
const file=path.join(process.cwd(),process.env.LMS_DATA_DIR||'.local-data','validation.json');await mkdir(path.dirname(file),{recursive:true});
let local;try{local=JSON.parse(await readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;local={sessions:{},enrollments:{}};}
local.adminBootstrap={userId:profile.id,email,tokenHash:createHash('sha256').update(token).digest('hex'),expiresAt:Date.now()+86400000,used:false};
await writeFile(file,JSON.stringify(local,null,2));
console.log(new URL('/setup#'+token,base).href);
