import "server-only";
import nodemailer from "nodemailer";
export const mailConfigured=()=>["SMTP_HOST","SMTP_USER","SMTP_PASSWORD","SMTP_FROM"].every(k=>!!process.env[k]);
export function appBaseUrl(){
 const url=process.env.APP_BASE_URL||process.env.NEXTAUTH_URL;
 if(!url)throw new Error("APP_BASE_URL or NEXTAUTH_URL is required");
 const parsed=new URL(url);
 if(parsed.protocol!=="https:"&&!["localhost","127.0.0.1"].includes(parsed.hostname))throw new Error("HTTPS app URL required");
 if(parsed.username||parsed.password||parsed.search||parsed.hash)throw new Error("Invalid base URL");
 return parsed.origin;
}
function escapeHtml(s:string){return s.replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]||ch))}
export async function sendAccountEmail(to:string,purpose:"invite"|"reset",token:string){
 if(!mailConfigured())throw new Error("SMTP is not configured");
 const port=Number(process.env.SMTP_PORT||465);
 if(![465,587].includes(port))throw new Error("SMTP port must be 465 or 587");
 const from=process.env.SMTP_FROM!;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from))throw new Error("Invalid SMTP sender");
 const transport=nodemailer.createTransport({
  host:process.env.SMTP_HOST!,port,secure:port===465,requireTLS:port===587,
  auth:{user:process.env.SMTP_USER!,pass:process.env.SMTP_PASSWORD!},
  tls:{minVersion:"TLSv1.2"},connectionTimeout:12000,greetingTimeout:12000,socketTimeout:15000
 });
 const url=appBaseUrl()+"/set-password?token="+encodeURIComponent(token);
 const invite=purpose==="invite";
 const subject=invite?"TCC - Activate your account":"TCC - Reset your password";
 const text=(invite?"You've been invited to TCC.":"A password reset was requested for your TCC account.")+"\n\nOne-time link (expires in "+(invite?"24 hours":"30 minutes")+"): "+url+"\n\nIgnore this email if unexpected. Never share the link.";
 const html='<div style="font-family:Arial,sans-serif"><h2>Team Command Center</h2><p>'+escapeHtml(invite?"You have been invited to activate your TCC account.":"A password reset was requested for your TCC account.")+'</p><p><a href="'+escapeHtml(url)+'">'+(invite?"Activate account":"Reset password")+'</a></p><p>This link expires in '+(invite?"24 hours":"30 minutes")+'.</p></div>';
 await transport.sendMail({from,to,subject,text,html});
}
