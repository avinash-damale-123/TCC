"use client";
import {signIn} from "next-auth/react";
export default function Login(){return <div className="login-wrap"><div className="login-card"><div className="login-logo">T</div><div className="eyebrow">SATGURU • INTERNAL WORKSPACE</div><h1>Team Command Center</h1><p>One place for your tasks, people, projects, and product feedback.</p><button className="btn primary wide" onClick={()=>signIn("google",{callbackUrl:"/"})}>Continue with Google Workspace →</button><span className="muted small">Authorized team members only. Administrator approval is required.</span></div></div>}
