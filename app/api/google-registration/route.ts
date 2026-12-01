import {NextRequest,NextResponse} from "next/server";
import {getServerSession} from "next-auth";
import {z} from "zod";
import {authOptions} from "@/lib/auth";
import {allowedEmail,rateLimit} from "@/lib/account";
import {query,transaction} from "@/lib/db";
export const runtime="nodejs";
type GoogleSession={user?:{email?:string|null,name?:string|null},authMethod?:string,googleSubject?:string};
async function googleIdentity(){
 const session=await getServerSession(authOptions) as GoogleSession|null;
 const email=session?.user?.email?.trim().toLowerCase(),subject=session?.googleSubject;
 if(session?.authMethod!=="google"||!email||!subject||!allowedEmail(email))return null;
 return {email,subject};
}
export async function GET(){
 try{
  const identity=await googleIdentity();if(!identity)return NextResponse.json({error:"Google sign-in required"},{status:401});
  const users=await query<{id:string,active:boolean}>("SELECT id,active FROM users WHERE email=$1 AND google_subject=$2",[identity.email,identity.subject]);
  if(users[0]?.active)return NextResponse.json({status:"approved",email:identity.email},{headers:{"Cache-Control":"no-store"}});
  const requests=await query<{status:string,requested_name:string,department:string,justification:string,review_note:string}>(
   "SELECT status,requested_name,department,justification,review_note FROM google_registration_requests WHERE email=$1 AND google_subject=$2",[identity.email,identity.subject]);
  return NextResponse.json({status:requests[0]?.status||"awaiting_details",email:identity.email,name:requests[0]?.requested_name||"",department:requests[0]?.department||"",justification:requests[0]?.justification||"",reviewNote:requests[0]?.status==="rejected"?requests[0].review_note:""},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Unable to load registration"},{status:500})}
}
export async function POST(request:NextRequest){
 try{
  if(request.headers.get("origin")!==new URL(request.url).origin)return NextResponse.json({error:"Invalid request origin"},{status:403});
  const identity=await googleIdentity();if(!identity)return NextResponse.json({error:"Google sign-in required"},{status:401});
  if(!(await rateLimit("google-registration",identity.email,5,60)))return NextResponse.json({error:"Too many requests. Please try later."},{status:429});
  const body=await request.json().catch(()=>null);
  const parsed=z.object({
   name:z.string().trim().min(2).max(120),
   department:z.string().trim().min(2).max(120),
   justification:z.string().trim().min(10).max(600)
  }).safeParse(body);
  if(!parsed.success)return NextResponse.json({error:"Name, department and reason are required"},{status:400});
  const {name,department,justification}=parsed.data;
  const result=await transaction(async client=>{
   const users=await client.query<{active:boolean,google_subject:string|null}>("SELECT active,google_subject FROM users WHERE email=$1 FOR UPDATE",[identity.email]);
   if(users.rows[0]?.active)return "approved";
   if(users.rows[0]?.google_subject&&users.rows[0].google_subject!==identity.subject)return "blocked";
   const previous=await client.query<{status:string,google_subject:string}>("SELECT status,google_subject FROM google_registration_requests WHERE email=$1 FOR UPDATE",[identity.email]);
   if(previous.rows[0]?.google_subject&&previous.rows[0].google_subject!==identity.subject)return "blocked";
   if(previous.rows[0]?.status==="approved")return "approved";
   const inserted=await client.query<{id:string}>(
    "INSERT INTO google_registration_requests(email,google_subject,requested_name,department,justification,status,requested_at) VALUES($1,$2,$3,$4,$5,'pending',now()) "+
    "ON CONFLICT(email) DO UPDATE SET requested_name=excluded.requested_name,department=excluded.department,justification=excluded.justification,status='pending',requested_at=now(),review_note='',decided_by=NULL,decided_at=NULL "+
    "WHERE google_registration_requests.google_subject=excluded.google_subject AND google_registration_requests.status<>'approved' RETURNING id",
    [identity.email,identity.subject,name,department,justification]);
   if(!inserted.rows.length)return "blocked";
   await client.query("INSERT INTO notifications(user_id,title,body,url) SELECT id,'TCC access approval','A Google Workspace user requested TCC access.','/' FROM users WHERE active=true AND role IN ('super_admin','admin')");
   return "pending";
  });
  if(result==="blocked")return NextResponse.json({error:"An account is already linked to another Google identity"},{status:409});
  return NextResponse.json({status:result});
 }catch{return NextResponse.json({error:"Unable to submit registration"},{status:500})}
}
