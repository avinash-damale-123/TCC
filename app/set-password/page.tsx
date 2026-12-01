"use client";
import {Suspense,useState} from "react";
import {useSearchParams} from "next/navigation";
function Form(){
 const token=useSearchParams().get("token")||"";
 const [password,setPassword]=useState(""),[confirm,setConfirm]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[done,setDone]=useState(false);
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(password!==confirm){setMessage("Passwords do not match");return}
  setBusy(true);setMessage("");
  try{const r=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"set-password",token,password})});const data=await r.json();if(!r.ok)throw new Error(data.error||"Cannot set password");setDone(true);setPassword("");setConfirm("");setMessage("Your password was saved. Sign in to TCC.")}
  catch(e){setMessage(e instanceof Error?e.message:"Unable to set password")}finally{setBusy(false)}
 }
 return <div className="login-wrap"><div className="login-card"><div className="login-logo">T</div><div className="eyebrow">TEAM COMMAND CENTER</div><h1>Set your password</h1>{!done&&<><p>Use 12–128 characters with uppercase, lowercase, number and symbol.</p><form className="login-form" onSubmit={submit}>
 <label className="form-field"><span>New password</span><input type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/></label>
 <label className="form-field"><span>Confirm password</span><input type="password" autoComplete="new-password" required value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>
 <button className="btn primary wide" disabled={busy||!token}>{busy?"Saving…":"Activate account"}</button></form></>}
 {message&&<p role="status" className="login-notice">{message}</p>}<p><a href="/login">Go to sign in</a></p></div></div>
}
export default function SetPassword(){return <Suspense fallback={<p>Loading…</p>}><Form/></Suspense>}
