"use client";
import {useEffect,useState} from "react";
import {signIn} from "next-auth/react";
export default function Login(){
 const [googleReady,setGoogleReady]=useState(false);const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[mode,setMode]=useState<"login"|"reset"|"bootstrap">("login");
 useEffect(()=>{fetch("/api/account",{cache:"no-store"}).then(r=>r.json()).then(v=>setGoogleReady(Boolean(v.googleConfigured))).catch(()=>{})},[]);
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setNotice("");
  try{
   if(mode!=="login"){
    const r=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:mode==="reset"?"request-reset":"bootstrap",email})});
    if(!r.ok)throw new Error("Unable to process the request. Contact your administrator.");
    setNotice("If eligible, check your work inbox for a secure link.");return;
   }
   const result=await signIn("credentials",{email,password,redirect:false,callbackUrl:"/"});
   if(result?.error){setNotice("Login failed. Check your credentials or activate your account from its invitation.");return}
   window.location.assign("/");
  }catch(e){setNotice(e instanceof Error?e.message:"Something went wrong")}finally{setBusy(false)}
 }
 return <div className="login-wrap"><div className="login-card"><div className="login-logo">T</div><div className="eyebrow">SATGURU • INTERNAL WORKSPACE</div><h1>Team Command Center</h1><p>{mode==="login"?"Sign in with your approved TCC email and password.":mode==="reset"?"Request a secure password-reset link.":"First administrator setup for approved accounts only."}</p>
 <form onSubmit={submit} className="login-form">
 <label className="form-field"><span>Work email</span><input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="employee@satgurutravel.com"/></label>
 {mode==="login"&&<label className="form-field"><span>Password</span><input type="password" autoComplete="current-password" minLength={12} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your TCC password"/></label>}
 <button disabled={busy} type="submit" className="btn primary wide">{busy?"Processing…":mode==="login"?"Sign in →":"Send secure email"}</button>
 </form>
 {mode==="login"&&<><div className="login-separator">or</div><button className="btn secondary wide" type="button" disabled={!googleReady} onClick={()=>signIn("google",{callbackUrl:"/register"})}>Sign in with Google Workspace</button>{!googleReady&&<p className="muted small">Google sign-in will be available after Google OAuth credentials are configured.</p>}<p className="muted small">First-time Google users must register and obtain administrator approval.</p></>}
 {notice&&<p className="login-notice" role="status">{notice}</p>}
 <div className="login-links"><button onClick={()=>{setMode(mode==="reset"?"login":"reset");setNotice("")}}>{mode==="reset"?"Back to sign in":"Forgot password?"}</button><button onClick={()=>{setMode(mode==="bootstrap"?"login":"bootstrap");setNotice("")}}>{mode==="bootstrap"?"Back to sign in":"First administrator setup"}</button></div>
 <span className="muted small">Individual employee accounts. Administrator approval is required.</span></div></div>
}
