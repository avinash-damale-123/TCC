import {NextRequest,NextResponse} from "next/server";
import {query,transaction} from "@/lib/db";
import {actor,bad,deny,err,isUuid,lead,management} from "@/lib/security";
import {taskOrDeny} from "@/lib/access";
import {z} from "zod";
const reply=(item:unknown,status=200)=>NextResponse.json({item},{status});
async function canReview(u:Awaited<ReturnType<typeof actor>>,task:{owner_id:string,team_id:string|null,visibility:string}){
 if(task.visibility==="personal")return false;
 if(management(u)||task.owner_id===u.id)return true;
 if(!lead(u)||!task.team_id)return false;
 const rows=await query("SELECT 1 FROM teams WHERE id=$1 AND lead_id=$2 UNION SELECT 1 FROM team_members WHERE team_id=$1 AND user_id=$2 AND membership_role='lead' AND active=true",[task.team_id,u.id]);
 return rows.length>0;
}
export async function GET(req:NextRequest){
 try{
 const u=await actor(),params=new URL(req.url).searchParams,kind=params.get("kind");
 if(kind==="templates")return NextResponse.json({items:await query("SELECT id,name,category,description,default_priority,approval_mode,checklist FROM task_templates WHERE active=true ORDER BY category,name LIMIT 200")});
 if(kind==="deadline"){
 const taskId=params.get("task_id");
 if(!isUuid(taskId))bad("Invalid task ID");await taskOrDeny(u,taskId!);
 return NextResponse.json({items:await query("SELECT d.*,requester.name AS requester_name,reviewer.name AS reviewer_name FROM deadline_requests d JOIN users requester ON requester.id=d.requester_id LEFT JOIN users reviewer ON reviewer.id=d.reviewer_id WHERE d.task_id=$1 ORDER BY d.created_at DESC LIMIT 100",[taskId])});
 }
 if(kind==="pendingDeadlines"){
 if(!lead(u))deny();
 const rows=await query<{owner_id:string;team_id:string|null;visibility:string} & import('pg').QueryResultRow>("SELECT d.*,t.title AS task_title,t.owner_id,t.team_id,t.visibility,req.name AS requester_name FROM deadline_requests d JOIN tasks t ON t.id=d.task_id JOIN users req ON req.id=d.requester_id WHERE d.status='pending' AND t.deleted_at IS NULL AND t.visibility<>'personal' ORDER BY d.created_at ASC LIMIT 100");
 const visible=[];for(const r of rows){if(await canReview(u,r))visible.push(r)}
 return NextResponse.json({items:visible});
 }
 bad("Unknown operation");
 }catch(e){return err(e)}
}
export async function POST(req:NextRequest){
 try{
 const u=await actor(),body=await req.json(),action=body.action;
 if(action==="deadlineRequest"){
 const parsed=z.object({task_id:z.string().uuid(),due_at:z.string().datetime({offset:true}),reason:z.string().trim().min(3).max(2000)}).parse(body);
 const task=await taskOrDeny(u,parsed.task_id);
 if(task.visibility==="personal")bad("You can edit the date of your own personal task directly");
 if(task.assignee_id!==u.id)deny("Only assigned employees may request an extension");
 const row=await transaction(async c=>{
 const existing=await c.query("SELECT 1 FROM deadline_requests WHERE task_id=$1 AND status='pending' LIMIT 1",[task.id]);
 if(existing.rowCount)bad("A deadline request is already pending");
 const result=await c.query("INSERT INTO deadline_requests(task_id,requester_id,proposed_due_at,reason) VALUES($1,$2,$3,$4) RETURNING *",[task.id,u.id,parsed.due_at,parsed.reason]);
 await c.query("INSERT INTO audit_log(actor_id,entity_type,entity_id,action,details) VALUES($1,'task',$2,'deadline_requested',$3::jsonb)",[u.id,task.id,JSON.stringify({request_id:result.rows[0].id,proposed_due_at:parsed.due_at})]);
 return result.rows[0]});
 return reply(row,201);
 }
 if(action==="resolveDeadline"){
 const parsed=z.object({id:z.string().uuid(),decision:z.enum(["approved","rejected"]),note:z.string().max(2000).optional()}).parse(body);
 const result=await transaction(async c=>{
 const found=await c.query("SELECT d.*,t.owner_id,t.team_id,t.visibility,t.deleted_at FROM deadline_requests d JOIN tasks t ON t.id=d.task_id WHERE d.id=$1 FOR UPDATE OF d",[parsed.id]);
 const item=found.rows[0];if(!item||item.status!=="pending"||item.deleted_at)bad("Request is no longer pending");
 if(!(await canReview(u,item)))deny("You are not an authorized reviewer");
 const next=await c.query("UPDATE deadline_requests SET status=$1,reviewer_id=$2,review_note=$3,resolved_at=now() WHERE id=$4 RETURNING *",[parsed.decision,u.id,parsed.note||null,parsed.id]);
 if(parsed.decision==="approved")await c.query("UPDATE tasks SET due_at=$1,updated_at=now() WHERE id=$2",[item.proposed_due_at,item.task_id]);
 await c.query("INSERT INTO audit_log(actor_id,entity_type,entity_id,action) VALUES($1,'task',$2,$3)",[u.id,item.task_id,"deadline_"+parsed.decision]);
 await c.query("INSERT INTO notifications(user_id,title,body,url) VALUES($1,$2,$3,$4)",[item.requester_id,"Deadline request "+parsed.decision,parsed.note||"Review completed","/?task="+item.task_id]);
 return next.rows[0]});
 return reply(result);
 }
 if(action==="template"){
 if(!lead(u))deny();
 const data=z.object({name:z.string().trim().min(3).max(160),category:z.string().trim().min(2).max(80),description:z.string().max(10000).default(""),default_priority:z.enum(["low","medium","high","critical"]).default("medium"),approval_mode:z.enum(["self","single","multi"]).default("self"),checklist:z.array(z.string().trim().min(1).max(500)).max(100).default([])}).parse(body);
 const rows=await query("INSERT INTO task_templates(name,category,description,default_priority,approval_mode,checklist,created_by) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7) RETURNING *",[data.name,data.category,data.description,data.default_priority,data.approval_mode,JSON.stringify(data.checklist),u.id]);
 return reply(rows[0],201);
 }
 bad("Unknown operation");
 }catch(e){return err(e)}
}
