"use client";
import {ArrowLeft,X,Mail,ShieldCheck} from "lucide-react";
import {createPortal} from "react-dom";
type Person={id:string,name:string,email:string,role:string,active?:boolean};
const label=(s:string)=>s.replace(/_/g," ").replace(/\b\w/g,c=>c.toUpperCase());
export default function PersonRecordDialog({person,onClose}:{person:Person,onClose:()=>void}){
 return createPortal(<div className="overlay tcc-record-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <section className="tcc-record-dialog" role="dialog" aria-modal="true" aria-label="Employee details">
   <header className="tcc-record-dialog-head"><div className="tcc-record-dialog-top"><button className="tcc-record-back" onClick={onClose}><ArrowLeft size={16}/> Back to Records</button><button className="icon-btn" aria-label="Close" onClick={onClose}><X size={18}/></button></div><div className="eyebrow">TCC / PEOPLE DIRECTORY</div><h2>{person.name}</h2><p>Employee account details · Read only</p></header>
   <div className="tcc-record-dialog-body">
    <div className="tcc-record-identity"><span>Employee</span><strong>{person.name}</strong><small>ID: {person.id}</small></div>
    <h3>Account information</h3>
    <div className="form-grid"><div className="form-field"><span><Mail size={14}/> Work email</span><strong>{person.email}</strong></div><div className="form-field"><span><ShieldCheck size={14}/> Role</span><strong>{label(person.role)}</strong></div></div>
    <p className="subhead">Account permission and password changes remain restricted to the existing TCC administration workflow.</p>
    <div className="tcc-record-dialog-actions"><button className="btn secondary" onClick={onClose}>Close</button></div>
   </div>
  </section></div>,document.body);
}