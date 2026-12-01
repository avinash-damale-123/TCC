"use client";
import {useEffect,useState} from "react";
import {signOut} from "next-auth/react";
type Status={status:string,email?:string,name?:string,department?:string,justification?:string,reviewNote?:string,error?:string};
export default function Register(){
 const [data,setData]=useState<Status|null>(null),[name,setName]=useState(""),[department,setDepartment]=useState(""),[justification,setJustification]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function load(){
  try{
   const response=await fetch("/api/google-registration",{cache:"no-store"});
   const body=await response.json();
   if(!response.ok){setMessage(body.error||"Google sign-in is required.");return}
   setData(body);setName(body.name||"");setDepartment(body.department||"");setJustification(body.justification||"");
   if(body.status==="approved")window.location.replace("/");
  }catch{setMessage("Registration status could not be loaded.")}
 }
 useEffect(()=>{void load()},[]);
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setMessage("");
  try{
   const response=await fetch("/api/google-registration",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,department,justification})});
   const body=await response.json();
   if(!response.ok)throw new Error(body.error||"Unable to submit request");
   setData(prev=>({...prev,status:body.status}));setMessage("Your request was submitted. An administrator must approve access before you can use TCC.");
  }catch(e){setMessage(e instanceof Error?e.message:"Unable to submit registration")}finally{setBusy(false)}
 }
 return <div className="login-wrap"><div className="login-card"><div className="login-logo">T</div><div className="eyebrow">SATGURU • INTERNAL WORKSPACE</div><h1>TCC Access Registration</h1>
  <p>{data?.email||"Sign in with Google Workspace to request access."}</p>
  {!data&&<p>{message||"Checking your Google account…"}</p>}
  {data?.status==="pending"&&<div className="login-notice"><strong>Awaiting administrator approval</strong><p>Your registration is submitted. Access to tasks and company information remains blocked until an administrator approves your account.</p></div>}
  {data?.status==="rejected"&&<div className="login-notice"><strong>Request not approved</strong><p>{data.reviewNote||"Contact your administrator if you need TCC access."}</p><p>You may submit a new request with updated details.</p></div>}
  {data&&["awaiting_details","rejected"].includes(data.status)&&<form className="login-form" onSubmit={submit}>
   <label className="form-field"><span>Full name *</span><input required minLength={2} maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>
   <label className="form-field"><span>Department / team *</span><input required minLength={2} maxLength={120} value={department} onChange={e=>setDepartment(e.target.value)}/></label>
   <label className="form-field"><span>Why do you need TCC access? *</span><textarea required minLength={10} maxLength={600} rows={3} value={justification} onChange={e=>setJustification(e.target.value)} /></label>
   <button className="btn primary wide" disabled={busy}>{busy?"Submitting…":"Request administrator approval"}</button>
  </form>}
  {message&&data&&<p role="status" className="login-notice">{message}</p>}
  {data?.status==="pending"&&<button className="btn secondary wide" onClick={()=>void load()}>Check approval status</button>}
  <div className="login-links"><button onClick={()=>signOut({callbackUrl:"/login"})}>Sign out / Switch account</button></div>
  <span className="muted small">Only approved users can access TCC. A valid Google Workspace account alone does not grant permission.</span>
 </div></div>;
}
