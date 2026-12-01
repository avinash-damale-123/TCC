"use client";
import {useEffect,useState} from "react";
import {createPortal} from "react-dom";
import {ArrowLeft,Check,Edit3,ExternalLink,X,Trash2} from "lucide-react";
type Resource={id:string,name:string,description?:string|null,status?:string|null,url?:string|null,created_at?:string,member_count?:number,lead_id?:string|null,lead_name?:string|null};
type Person={id:string,name:string};
export default function ResourceRecordDialog({kind,record,users,canEdit,onClose,onSaved}:{
 kind:"team"|"project"|"tool",record:Resource,users:Person[],canEdit:boolean,onClose:()=>void,onSaved:()=>Promise<void>
}){
 const [mode,setMode]=useState<"read"|"edit"|"delete">("read");
 const [name,setName]=useState(record.name),[description,setDescription]=useState(record.description||""),[url,setUrl]=useState(record.url||""),[leadId,setLeadId]=useState(record.lead_id||"");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[deleteConfirmation,setDeleteConfirmation]=useState("");
 const dirty=name!==record.name||description!==(record.description||"")||url!==(record.url||"")||leadId!==(record.lead_id||"");
 function close(){if(busy)return;if(mode==="edit"&&dirty&&!window.confirm("Discard unsaved changes?"))return;onClose()}
 useEffect(()=>{const handler=(event:KeyboardEvent)=>{if(event.key==="Escape")close()};document.addEventListener("keydown",handler);return()=>document.removeEventListener("keydown",handler)},[busy,dirty,mode]);
 async function save(event:React.FormEvent){
  event.preventDefault();if(!canEdit)return;
  setBusy(true);setError("");
  try{
   const body={action:kind,id:record.id,name:name.trim(),description:description.trim(),url:url.trim(),lead_id:leadId||null};
   const result=await fetch("/api/work",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
   const data=await result.json();
   if(!result.ok)throw new Error(data.error||"Save failed");
   await onSaved();onClose();
  }catch(e){setError(e instanceof Error?e.message:"Unable to save record")}finally{setBusy(false)}
 }
 async function remove(event:React.FormEvent){
  event.preventDefault();if(!canEdit||deleteConfirmation.trim()!==record.name.trim())return;
  setBusy(true);setError("");
  try{
   const result=await fetch("/api/work",{method:"DELETE",headers:{"content-type":"application/json"},body:JSON.stringify({action:kind,id:record.id,confirmName:deleteConfirmation})});
   const data=await result.json();
   if(!result.ok){const deps=Array.isArray(data.dependencies)?data.dependencies.map((d:{source:string,count:number})=>d.source+" ("+d.count+")").join(", "):"";throw new Error((data.error||"Delete failed")+(deps?" Linked: "+deps:""))}
   await onSaved();onClose();
  }catch(e){setError(e instanceof Error?e.message:"Unable to delete record")}finally{setBusy(false)}
 }
 const label=kind==="team"?"Team":kind==="project"?"Project":"Tool";
 return createPortal(<div className="overlay tcc-record-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
  <section className="tcc-record-dialog" role="dialog" aria-modal="true" aria-label={label+" "+(mode==="edit"?"edit":mode==="delete"?"delete confirmation":"details")}>
   <div className="tcc-record-dialog-head"><div className="tcc-record-dialog-top"><button className="tcc-record-back" onClick={close}><ArrowLeft size={17}/> Back to Records</button><div className="action-pair">{canEdit&&mode==="read"&&<><button className="btn secondary small" onClick={()=>setMode("edit")}><Edit3 size={15}/> Edit</button><button className="btn tcc-delete-action small" onClick={()=>{setError("");setMode("delete")}}><Trash2 size={15}/> Delete</button></>}<button className="icon-btn" aria-label="Close details" onClick={close}><X size={19}/></button></div></div><div className="eyebrow">TCC / {label.toUpperCase()} DIRECTORY</div><h2>{mode==="edit"?"Edit "+label:mode==="delete"?"Delete "+label:record.name}</h2><p>{mode==="edit"?"Update permitted fields and save your changes.":mode==="delete"?"Confirm deletion. Linked records cannot be deleted.":"View record details. Use Edit if you have permission."}</p></div>
   <form onSubmit={mode==="delete"?remove:save} className="tcc-record-dialog-body">
    <div className="tcc-record-identity"><span>{label} Record</span><strong>{record.name}</strong><small>ID: {record.id}</small></div>
    {mode==="delete"&&<div className="tcc-delete-confirmation"><strong>Delete this ${label}?</strong><p>This operation removes an unlinked record. Existing tasks, team memberships and related data are protected. Type the exact record name to confirm:</p><label className="form-field"><span>Confirm name: ${record.name}</span><input autoFocus value={deleteConfirmation} onChange={e=>setDeleteConfirmation(e.target.value)} autoComplete="off" placeholder="Type record name"/></label></div>}
    <h3>Basic Information</h3>
    <div className="form-grid"><label className="form-field"><span>{label} name *</span>{mode==="edit"?<input required minLength={2} maxLength={160} value={name} onChange={e=>setName(e.target.value)}/>:<strong>{record.name}</strong>}</label>
     <label className="form-field"><span>Record status</span><strong>{record.status||"Active"}</strong></label></div>
    {kind==="team"?<div className="form-grid"><label className="form-field"><span>Team lead</span>{mode==="edit"?<select value={leadId} onChange={e=>setLeadId(e.target.value)}><option value="">Not assigned</option>{users.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select>:<strong>{record.lead_name||"Not assigned"}</strong>}</label><label className="form-field"><span>Active members</span><strong>{record.member_count??0}</strong></label></div>:<><label className="form-field"><span>Description</span>{mode==="edit"?<textarea rows={5} value={description} maxLength={4000} onChange={e=>setDescription(e.target.value)}/>:<p className="tcc-read-value">{record.description||"No description"}</p>}</label>{kind==="tool"&&<label className="form-field"><span>Tool URL</span>{mode==="edit"?<input type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://..."/>:record.url?<a target="_blank" rel="noopener noreferrer" href={record.url}>{record.url} <ExternalLink size={14}/></a>:<strong>Not set</strong>}</label>}</>}
    <h3>Record Metadata</h3><div className="form-grid"><label className="form-field"><span>Created at</span><strong>{record.created_at?new Date(record.created_at).toLocaleString("en-IN"):"Not available"}</strong></label><label className="form-field"><span>Record ID</span><strong className="id-text">{record.id}</strong></label></div>
    {error&&<div className="error-box" role="alert">{error}</div>}
    <div className="tcc-record-dialog-actions">{mode==="edit"?<><button type="button" className="btn secondary" onClick={()=>{if(dirty&&!window.confirm("Discard unsaved changes?"))return;setMode("read");setError("");setName(record.name);setDescription(record.description||"");setUrl(record.url||"");setLeadId(record.lead_id||"")}}>Cancel</button><button type="submit" className="btn primary" disabled={busy||!dirty||!name.trim()}><Check size={16}/>{busy?"Saving…":"Save changes"}</button></>:mode==="delete"?<><button type="button" className="btn secondary" onClick={()=>{setMode("read");setDeleteConfirmation("");setError("")}}>Cancel</button><button type="submit" className="btn tcc-delete-action" disabled={busy||deleteConfirmation.trim()!==record.name.trim()}><Trash2 size={15}/>{busy?"Deleting…":"Delete record"}</button></>:<button type="button" className="btn secondary" onClick={close}>Close</button>}</div>
   </form>
  </section></div>,document.body);
}
