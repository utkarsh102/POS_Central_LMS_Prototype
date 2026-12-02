'use client';
import { useState } from 'react';
import { Eye,EyeOff,LoaderCircle,LockKeyhole,UserPlus,CheckCircle2 } from 'lucide-react';
export default function PasswordAccess(){
  const [forgot,setForgot]=useState(false);
  const [register,setRegister]=useState(false),[visible,setVisible]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();const form=e.currentTarget;const values=Object.fromEntries(new FormData(form));setBusy(true);setError('');setMessage('');try{
    const r=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...values,type:forgot?'forgot-password':register?'register':'login'})});const j=await r.json();if(!r.ok)throw new Error(j.error);
    if(forgot){form.reset();setMessage(j.message);}else if(register){form.reset();setRegister(false);setMessage(j.message);}else window.location.assign(j.passwordChangeRequired?'/change-password':'/');
  }catch(e:any){setError(e.message);}finally{setBusy(false);}}
  return <div className="password-access"><div className="auth-tabs" aria-label="Account access"><button type="button" className={!register?'selected':''} onClick={()=>{setForgot(false);setRegister(false);setError('');setMessage('');}}>Sign in</button><button type="button" className={register?'selected':''} onClick={()=>{setForgot(false);setRegister(true);setError('');setMessage('');}}>Create account</button></div>
    {message&&<div className="admin-success" role="status"><CheckCircle2 size={20}/><span>{message}</span></div>}
    {forgot&&<><h2>Forgot password?</h2><p className="auth-hint">Send a request to your Super Admin. They will verify your identity and provide a temporary password.</p></>}<form key={forgot?'forgot':register?'register':'login'} onSubmit={submit}>
      {register&&<><label className="field-label" htmlFor="account-name">Full name<input id="account-name" name="name" required minLength={2} maxLength={80} autoComplete="name"/></label><label className="field-label" htmlFor="account-department">Department<select id="account-department" name="department" required defaultValue=""><option value="" disabled>Choose your department</option>{['Sales','Operations','Finance','Support'].map(d=><option key={d}>{d}</option>)}</select></label></>}
      <label className="field-label" htmlFor="account-email">Email address <span className="muted">(your login ID)</span><input id="account-email" type="email" name="email" required maxLength={254} autoComplete="username" placeholder="name@company.com"/></label>
      {!forgot&&<label className="field-label" htmlFor="account-password">Password<div className="password-input"><input id="account-password" name="password" type={visible?'text':'password'} required minLength={register?12:1} maxLength={128} autoComplete={register?'new-password':'current-password'}/><button type="button" className="icon-button" aria-label={visible?'Hide password':'Show password'} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div></label>}
      {register&&<><p className="auth-hint">Use at least 12 characters. A memorable passphrase works well.</p><label className="field-label" htmlFor="account-confirm">Confirm password<input id="account-confirm" name="confirmPassword" type="password" required minLength={12} maxLength={128} autoComplete="new-password"/></label></>}
      {error&&<p className="error-message" role="alert">{error}</p>}
      <button className="button primary full-width" disabled={busy}>{busy?<LoaderCircle size={18} className="spin"/>:register?<UserPlus size={18}/>:<LockKeyhole size={18}/>} {forgot?'Request password reset':register?'Create my account':'Sign in'}</button>
      {!register&&!forgot&&<button type="button" className="text-link" onClick={()=>{setForgot(true);setError('');setMessage('');}}>Forgot password?</button>}<p className="form-footnote">{forgot?'No email is sent automatically. Your request appears in the Super Admin workspace.':register?'Your Super Admin will review and activate your account.':'Use the same email and password each time you return.'}</p>
    </form></div>;
}
