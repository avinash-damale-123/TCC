import {NextRequest,NextResponse} from "next/server";
import {actor,err,deny} from "@/lib/security";
import {validEmail,allowedEmail,rateLimit,inviteAccount,requestPasswordReset,redeemToken} from "@/lib/account";
import {hashPassword,validatePassword} from "@/lib/password";
import {query} from "@/lib/db";
import {mailConfigured} from "@/lib/mailer";
import {z} from "zod";
export const runtime="nodejs";
export async function GET(){return NextResponse.json({smtpConfigured:mailConfigured(),googleConfigured:Boolean(process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET),authMode:"credentials-with-optional-google"},{headers:{"Cache-Control":"no-store"}})}
const generic={message:"If this address is eligible, an email will be sent."};
export async function POST(req:NextRequest){
 try{
  const b=await req.json().catch(()=>null);if(!b||typeof b!=="object")return NextResponse.json({error:"Invalid request"},{status:400});
  const action=b.action;
  if(action==="bootstrap"){
   const data=z.object({email:z.string().email().max(254)}).parse(b);
   const email=data.email.trim().toLowerCase();
   const admins=(process.env.ADMIN_EMAILS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
   if(!admins.includes(email)||!allowedEmail(email))return NextResponse.json(generic);
   if(!(await rateLimit("bootstrap",email,3,60)))return NextResponse.json(generic);
   const existingAdmin=await query("SELECT 1 FROM users WHERE role='super_admin' AND active=true AND email_verified_at IS NOT NULL AND password_hash IS NOT NULL LIMIT 1");
   if(existingAdmin.length)return NextResponse.json(generic);
   const user=await query<{role:string}>("SELECT role FROM users WHERE email=$1",[email]);
   if(user.length&&user[0].role!=="super_admin")return NextResponse.json(generic);
   await inviteAccount(null,email,email.split("@")[0],"super_admin");
   return NextResponse.json(generic);
  }
  if(action==="invite"){
   const u=await actor();if(!["super_admin","admin"].includes(u.role))deny("Only administrators can invite employees");
   const data=z.object({email:z.string().email().max(254),name:z.string().trim().min(2).max(150),role:z.enum(["admin","manager","team_lead","member","viewer"]).default("member")}).parse(b);
   if(!(await rateLimit("invite",u.id,20,60)))return NextResponse.json({error:"Too many invitations"},{status:429});
   await inviteAccount(u.id,data.email,data.name,data.role);
   return NextResponse.json({ok:true});
  }
  if(action==="request-reset"){
   const data=z.object({email:z.string().email().max(254)}).safeParse(b);
   if(!data.success)return NextResponse.json(generic);
   const email=data.data.email.trim().toLowerCase();
   if(!validEmail(email)||!allowedEmail(email))return NextResponse.json(generic);
   if(!(await rateLimit("reset",email,3,60)))return NextResponse.json(generic);
   await requestPasswordReset(email);
   return NextResponse.json(generic);
  }
  if(action==="set-password"){
   const data=z.object({token:z.string().regex(/^[0-9a-f]{64}$/),password:z.string().min(12).max(128)}).parse(b);
   if(!validatePassword(data.password))return NextResponse.json({error:"Use 12+ characters with uppercase, lowercase, number and symbol"},{status:400});
   if(!(await rateLimit("redeem",data.token,8,60)))return NextResponse.json({error:"Too many attempts"},{status:429});
   return NextResponse.json(await redeemToken(data.token,await hashPassword(data.password)));
  }
  return NextResponse.json({error:"Unknown action"},{status:400});
 }catch(e){
  if(e instanceof z.ZodError)return NextResponse.json({error:e.issues[0]?.message||"Invalid input"},{status:400});
  return err(e);
 }
}
