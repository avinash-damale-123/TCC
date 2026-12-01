"use client";
import {useEffect,useState} from "react";
type RequestItem={
 id:string,email:string,requested_name:string,department:string,justification:string,status:string,
 requested_at:string,review_note:string,decided_at:string|null,decided_by_name:string|null
};
export default function GoogleApprovalQueue({superAdmin}:{superAdmin:boolean}){
 const [items,setItems]=useState<RequestItem[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [working,setWorking]=useState<string|null>(null);
 const [roles,setRoles]=useState<Record<string,string>>({});
 const [notes,setNotes]=useState<Record<string,string>>({});
 async function refresh(){
  setLoading(true);setError("");
  try{
   const response=await fetch("/api/admin/google-registrations",{cache:"no-store"});
   const body=await response.json();
   if(!response.ok)throw new Error(body.error||"Approval queue unavailable");
   setItems(body.items||[]);
  }catch(e){setError(e instanceof Error?e.message:"Unable to fetch approval requests")}
  finally{setLoading(false)}
 }
 useEffect(()=>{void refresh()},[]);
 async function decide(id:string,decision:"approve"|"reject"){
  if(working)return;
  if(decision==="reject"&&!notes[id]?.trim()){setError("Please enter a reason before rejecting a registration.");return}
  setWorking(id);setError("");
  try{
   const response=await fetch("/api/admin/google-registrations",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({id,decision,role:roles[id]||"member",note:notes[id]||""})
   });
   const body=await response.json();
   if(!response.ok)throw new Error(body.error||"Unable to process request");
   await refresh();
  }catch(e){setError(e instanceof Error?e.message:"Unable to process request")}
  finally{setWorking(null)}
 }
 const pending=items.filter(i=>i.status==="pending");
 return <section style={{marginTop:28}}>
  <div className="panel-heading">
   <div><h2>Google Workspace access approvals</h2><p>Employees must submit registration details and receive explicit administrator approval before using TCC.</p></div>
   <button className="btn secondary" onClick={()=>void refresh()} disabled={loading}>Refresh</button>
  </div>
  {error&&<p role="alert" className="login-notice">{error}</p>}
  {loading?<p className="subhead">Loading approval requests…</p>:pending.length===0?<p className="subhead">No pending Google registrations.</p>:pending.map(item=><article key={item.id} className="directory-card" style={{marginBottom:12,padding:18}}>
   <strong>{item.requested_name}</strong><p className="subhead">{item.email} · {item.department}</p>
   <p style={{whiteSpace:"pre-wrap",fontSize:13,margin:"12px 0"}}>{item.justification}</p>
   <p className="subhead">Requested: {new Date(item.requested_at).toLocaleString("en-IN")}</p>
   <div className="form-grid">
    <label className="form-field"><span>Assign role upon approval</span>
     <select value={roles[item.id]||"member"} onChange={e=>setRoles(v=>({...v,[item.id]:e.target.value}))}>
      <option value="member">Member</option><option value="viewer">Viewer</option>
      {superAdmin&&<><option value="team_lead">Team lead</option><option value="manager">Manager</option><option value="admin">Admin</option></>}
     </select></label>
    <label className="form-field"><span>Admin note (required for rejection)</span>
     <input value={notes[item.id]||""} onChange={e=>setNotes(v=>({...v,[item.id]:e.target.value}))} maxLength={1000} placeholder="Decision reason (optional for approval)"/></label>
   </div>
   <div className="action-pair">
    <button disabled={working!==null} className="btn primary" onClick={()=>void decide(item.id,"approve")}>{working===item.id?"Processing…":"Approve access"}</button>
    <button disabled={working!==null} className="btn secondary" onClick={()=>void decide(item.id,"reject")}>Reject request</button>
   </div>
  </article>)}
  {items.some(x=>x.status==="rejected"||x.status==="approved")&&<p className="subhead">{items.filter(x=>x.status==="approved").length} approved · {items.filter(x=>x.status==="rejected").length} rejected requests recorded.</p>}
 </section>;
}
