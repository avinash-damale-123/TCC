import {NextRequest,NextResponse} from "next/server";
import {z} from "zod";
import {actor,err,deny} from "@/lib/security";
import {query,transaction} from "@/lib/db";
export const runtime="nodejs";
export async function GET(){
 try{
  const admin=await actor();if(!["admin","super_admin"].includes(admin.role))deny();
  const requests=await query<{
   id:string,email:string,requested_name:string,department:string,justification:string,status:string,requested_at:string,
   review_note:string,decided_at:string|null,decided_by_name:string|null
  }>(
   "SELECT r.id,r.email,r.requested_name,r.department,r.justification,r.status,r.requested_at,r.review_note,r.decided_at,u.name AS decided_by_name "+
   "FROM google_registration_requests r LEFT JOIN users u ON u.id=r.decided_by ORDER BY CASE WHEN r.status='pending' THEN 0 ELSE 1 END,r.requested_at DESC LIMIT 200");
  return NextResponse.json({items:requests},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return err(e)}
}
export async function POST(request:NextRequest){
 try{
  if(request.headers.get("origin")!==new URL(request.url).origin)return NextResponse.json({error:"Invalid request origin"},{status:403});
  const admin=await actor();if(!["super_admin","admin"].includes(admin.role))deny("Administrator approval required");
  const body=await request.json().catch(()=>null);
  const parsed=z.object({
   id:z.string().uuid(),
   decision:z.enum(["approve","reject"]),
   role:z.enum(["viewer","member","team_lead","manager","admin"]).default("member"),
   note:z.string().trim().max(1000).default("")
  }).safeParse(body);
  if(!parsed.success)return NextResponse.json({error:"Invalid approval decision"},{status:400});
  const {id,decision,role,note}=parsed.data;
  if(decision==="approve"&&admin.role!=="super_admin"&&!["viewer","member"].includes(role))deny("Only super administrators can grant elevated roles");
  const result=await transaction(async client=>{
   const rows=await client.query<{id:string,email:string,google_subject:string,requested_name:string,department:string,status:string}>(
    "SELECT id,email,google_subject,requested_name,department,status FROM google_registration_requests WHERE id=$1 FOR UPDATE",[id]);
   const r=rows.rows[0];if(!r)return "missing";
   if(r.status!=="pending")return "already_resolved";
   if(decision==="reject"){
    await client.query("UPDATE google_registration_requests SET status='rejected',review_note=$1,decided_at=now(),decided_by=$2 WHERE id=$3",[note,admin.id,id]);
    await client.query("INSERT INTO audit_log(actor_id,entity_type,entity_id,action,details) VALUES($1,'google_registration',$2,'rejected',$3::jsonb)",[admin.id,id,JSON.stringify({email:r.email})]);
    return "rejected";
   }
   const existing=await client.query<{id:string,active:boolean,google_subject:string|null}>("SELECT id,active,google_subject FROM users WHERE email=$1 FOR UPDATE",[r.email]);
   const user=existing.rows[0];
   if(user?.active||user?.google_subject&&user.google_subject!==r.google_subject)return "conflict";
   const identities=await client.query("SELECT id FROM users WHERE google_subject=$1 AND email<>$2 LIMIT 1",[r.google_subject,r.email]);
   if(identities.rows.length)return "conflict";
   let userId:string;
   if(user){
    const updated=await client.query<{id:string}>(
     "UPDATE users SET name=$1,department=$2,role=$3,active=true,email_verified_at=COALESCE(email_verified_at,now()),google_subject=$4,password_version=password_version+1 WHERE id=$5 RETURNING id",
     [r.requested_name,r.department,role,r.google_subject,user.id]);
    userId=updated.rows[0].id;
   }else{
    const created=await client.query<{id:string}>(
     "INSERT INTO users(email,name,department,role,active,email_verified_at,google_subject) VALUES($1,$2,$3,$4,true,now(),$5) RETURNING id",
     [r.email,r.requested_name,r.department,role,r.google_subject]);
    userId=created.rows[0].id;
   }
   await client.query("UPDATE google_registration_requests SET status='approved',decided_at=now(),decided_by=$1,approved_user_id=$2,review_note=$3 WHERE id=$4",[admin.id,userId,note,id]);
   await client.query("INSERT INTO audit_log(actor_id,entity_type,entity_id,action,details) VALUES($1,'google_registration',$2,'approved',$3::jsonb)",[admin.id,id,JSON.stringify({email:r.email,role})]);
   return "approved";
  });
  if(result==="missing")return NextResponse.json({error:"Request not found"},{status:404});
  if(result==="already_resolved"||result==="conflict")return NextResponse.json({error:"Request already processed or account conflict"},{status:409});
  return NextResponse.json({status:result});
 }catch(e){return err(e)}
}
