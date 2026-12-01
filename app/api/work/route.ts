import {NextRequest,NextResponse} from "next/server";
import {query,transaction} from "@/lib/db";
import {actor,err,bad,deny,lead,management,isUuid} from "@/lib/security";
import {canAssign,taskOrDeny} from "@/lib/access";
import {inviteAccount} from "@/lib/account";
const statuses=["created","assigned","in_process","for_review","completed","on_hold","blocked","dead"];
const valid=(x:unknown,options:string[])=>typeof x==="string"&&options.includes(x);
const required=(v:unknown,n=2,max=10000)=>typeof v==="string"&&v.trim().length>=n&&v.length<=max;
async function audit(user:string,entity:string,id:string,action:string){await query("INSERT INTO audit_log(actor_id,entity_type,entity_id,action) VALUES($1,$2,$3,$4)",[user,entity,id,action])}
export async function GET(req:NextRequest){try{
 const u=await actor(),s=new URL(req.url).searchParams,kind=s.get("kind")||"dashboard";
 if(kind==="me")return NextResponse.json({user:u});
 if(kind==="users")return NextResponse.json({items:await query("SELECT id,name,email,role,active,department FROM users WHERE active=true ORDER BY name LIMIT 500")});
 if(kind==="teams")return NextResponse.json({items:await query("SELECT t.*,u.name AS lead_name,(SELECT count(*)::int FROM team_members m WHERE m.team_id=t.id AND m.active) AS member_count FROM teams t LEFT JOIN users u ON u.id=t.lead_id ORDER BY t.name LIMIT 200")});
 if(kind==="memberships")return NextResponse.json({items:await query("SELECT m.team_id,m.user_id,m.membership_role,t.name AS team_name,u.name AS user_name FROM team_members m JOIN teams t ON t.id=m.team_id JOIN users u ON u.id=m.user_id WHERE m.active=true ORDER BY t.name,u.name LIMIT 1000")});
 if(kind==="projects")return NextResponse.json({items:await query("SELECT * FROM projects WHERE archived_at IS NULL ORDER BY created_at DESC LIMIT 200")});
 if(kind==="tools")return NextResponse.json({items:await query("SELECT * FROM tools ORDER BY name LIMIT 200")});
 if(kind==="tasks"||kind==="dashboard"){
 const rows=await query("SELECT t.*,a.name AS assignee_name,o.name AS owner_name,p.name AS project_name FROM tasks t LEFT JOIN users a ON a.id=t.assignee_id JOIN users o ON o.id=t.owner_id LEFT JOIN projects p ON p.id=t.project_id WHERE t.deleted_at IS NULL AND ((t.visibility='personal' AND t.creator_id=$1) OR (t.visibility<>'personal' AND ($2::boolean OR t.creator_id=$1 OR t.owner_id=$1 OR t.assignee_id=$1 OR t.reviewer_id=$1 OR t.visibility='all' OR EXISTS(SELECT 1 FROM task_collaborators c WHERE c.task_id=t.id AND c.user_id=$1) OR (t.visibility='team' AND EXISTS(SELECT 1 FROM team_members m WHERE m.team_id=t.team_id AND m.user_id=$1 AND m.active)) OR (t.visibility='project' AND EXISTS(SELECT 1 FROM project_members m WHERE m.project_id=t.project_id AND m.user_id=$1))))) ORDER BY CASE WHEN t.status='completed' THEN 1 ELSE 0 END,t.due_at ASC NULLS LAST,t.created_at DESC LIMIT 250",[u.id,management(u)]);
 const active=rows.filter(t=>!["completed","dead"].includes(t.status));const metrics={active:active.length,overdue:active.filter(t=>t.due_at&&new Date(t.due_at).getTime()<Date.now()).length,review:active.filter(t=>t.status==="for_review").length,blocked:active.filter(t=>t.status==="blocked").length,completed:rows.filter(t=>t.status==="completed").length};
 return NextResponse.json(kind==="dashboard"?{items:rows,metrics}:{items:rows});
 }
 if(kind==="task"){const id=s.get("id");if(!isUuid(id))bad("Invalid task");const task=await taskOrDeny(u,id!);const comments=await query("SELECT c.*,v.name AS author_name FROM comments c JOIN users v ON v.id=c.author_id WHERE c.task_id=$1 ORDER BY c.created_at",[id]);const checklist=await query("SELECT * FROM task_checklist WHERE task_id=$1 ORDER BY position",[id]);return NextResponse.json({item:task,comments,checklist})}
 if(kind==="feedback"){return NextResponse.json({items:await query("SELECT f.*,u.name AS reporter_name,t.name AS tool_name FROM feedback f JOIN users u ON u.id=f.reporter_id LEFT JOIN tools t ON t.id=f.tool_id WHERE f.reporter_id=$1 OR $2::boolean OR EXISTS(SELECT 1 FROM project_members m WHERE m.project_id=f.project_id AND m.user_id=$1) ORDER BY f.created_at DESC LIMIT 250",[u.id,management(u)])})}
 if(kind==="delegations"){return NextResponse.json({items:await query("SELECT d.*,t.title AS task_title,v.name AS requester_name FROM delegation_requests d JOIN tasks t ON t.id=d.task_id JOIN users v ON v.id=d.requester_id WHERE d.requester_id=$1 OR t.owner_id=$1 OR $2::boolean ORDER BY d.created_at DESC LIMIT 100",[u.id,management(u)])})}
 bad("Unknown resource");
 }catch(e){return err(e)}}
export async function POST(req:NextRequest){try{
 const u=await actor(),b=await req.json().catch(()=>bad("Invalid request")),action=String(b.action||"");
 if(action==="task"){
 if(!required(b.title,3,240))bad("Task title requires 3–240 characters");
 const personal=b.visibility==="personal"||b.type==="personal";const assignee=personal?u.id:(isUuid(b.assignee_id)?b.assignee_id:u.id);
 const owner=personal?u.id:(isUuid(b.owner_id)?b.owner_id:u.id);
 if(!personal && b.visibility==="team"&&!isUuid(b.team_id))bad("Team visibility requires a team");
 if(!personal && b.visibility==="project"&&!isUuid(b.project_id))bad("Project visibility requires a project");
 if(!personal&&!(await canAssign(u,assignee,isUuid(b.team_id)?b.team_id:null)))deny("Assignment requires an authorized team lead");
 if(!management(u)&&owner!==u.id)deny("Only authorized managers can transfer accountability");
 if(personal&&(b.team_id||b.project_id||b.reviewer_id))bad("Private tasks cannot be shared");
 if(!valid(b.priority||"medium",["low","medium","high","critical"]))bad("Invalid priority");
 const type=personal?"personal":valid(b.type,["individual","team","project","recurring","testing"]) ? b.type : "individual";
 const visibility=personal?"personal":valid(b.visibility,["assigned","team","project","all"])?b.visibility:"assigned";
 const approval=personal?"self":valid(b.approval_mode,["self","single","multi"])?b.approval_mode:"self";
 if(approval!=="self"&&!isUuid(b.reviewer_id))bad("Select an authorized reviewer");
 if(approval!=="self"&&(b.reviewer_id===assignee||b.reviewer_id===u.id&&assignee===u.id))bad("Independent reviewer required");
 if(approval==="multi")bad("Multi-level approval needs approval-step configuration; use single approval until configured");
 const rows=await query("INSERT INTO tasks(title,description,type,visibility,priority,creator_id,owner_id,assignee_id,reviewer_id,team_id,project_id,approval_mode,due_at,estimated_minutes,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *",[b.title.trim(),String(b.description||""),type,visibility,b.priority||"medium",u.id,owner,assignee,personal?null:(isUuid(b.reviewer_id)?b.reviewer_id:null),personal?null:(isUuid(b.team_id)?b.team_id:null),personal?null:(isUuid(b.project_id)?b.project_id:null),approval,b.due_at||null,Number.isInteger(b.estimated_minutes)?b.estimated_minutes:null,personal?"created":"assigned"]);
 await audit(u.id,"task",rows[0].id,"created");return NextResponse.json({item:rows[0]},{status:201});
 }
 if(action==="comment"){if(!isUuid(b.task_id)||!required(b.body,1,10000))bad("Comment required");await taskOrDeny(u,b.task_id);const rows=await query("INSERT INTO comments(task_id,author_id,body) VALUES($1,$2,$3) RETURNING *",[b.task_id,u.id,b.body.trim()]);await audit(u.id,"task",b.task_id,"commented");return NextResponse.json({item:rows[0]},{status:201})}
 if(action==="checklist"){if(!isUuid(b.task_id)||!required(b.label,2,500))bad("Checklist label required");const t=await taskOrDeny(u,b.task_id);if(t.assignee_id!==u.id&&t.owner_id!==u.id&&!management(u))deny();const rows=await query("INSERT INTO task_checklist(task_id,label) VALUES($1,$2) RETURNING *",[t.id,b.label.trim()]);return NextResponse.json({item:rows[0]},{status:201})}
 if(action==="delegation"){if(!isUuid(b.task_id)||!isUuid(b.proposed_assignee_id)||!required(b.reason,3,1000))bad("Reason and colleague required");const t=await taskOrDeny(u,b.task_id);if(t.visibility==="personal")deny("Personal tasks cannot be delegated");if(t.assignee_id!==u.id&&!lead(u))deny();const rows=await query("INSERT INTO delegation_requests(task_id,requester_id,proposed_assignee_id,reason) VALUES($1,$2,$3,$4) RETURNING *",[t.id,u.id,b.proposed_assignee_id,b.reason.trim()]);await audit(u.id,"delegation",rows[0].id,"requested");return NextResponse.json({item:rows[0]},{status:201})}
 if(action==="resolveDelegation"){if(!isUuid(b.id)||!valid(b.decision,["approved","rejected"]))bad();const rows=await query("SELECT d.*,t.owner_id,t.team_id FROM delegation_requests d JOIN tasks t ON t.id=d.task_id WHERE d.id=$1",[b.id]);const d=rows[0];if(!d||d.status!=="pending")bad("Request unavailable");if(!lead(u)&&d.owner_id!==u.id)deny();if(b.decision==="approved"&&!(await canAssign(u,d.proposed_assignee_id,d.team_id)))deny("Receiving-team authorization needed");await query("UPDATE delegation_requests SET status=$1,reviewer_id=$2,review_note=$3,resolved_at=now() WHERE id=$4",[b.decision,u.id,String(b.note||""),b.id]);if(b.decision==="approved")await query("UPDATE tasks SET assignee_id=$1,status='assigned',updated_at=now() WHERE id=$2",[d.proposed_assignee_id,d.task_id]);await audit(u.id,"delegation",d.id,b.decision);return NextResponse.json({ok:true})}
 if(action==="project"||action==="tool"||action==="team"){if(!lead(u))deny();if(!required(b.name,2,160))bad("Name required");let sql=action==="project"?"INSERT INTO projects(name,description,owner_id,created_by) VALUES($1,$2,$3,$3) RETURNING *":action==="tool"?"INSERT INTO tools(name,description) VALUES($1,$2) RETURNING *":"INSERT INTO teams(name,lead_id) VALUES($1,$2) RETURNING *";if(action==="team"&&!management(u))deny();const params=action==="team"?[b.name.trim(),isUuid(b.lead_id)?b.lead_id:null]:action==="tool"?[b.name.trim(),String(b.description||"")]:[b.name.trim(),String(b.description||""),u.id];const rows=await query(sql,params);await audit(u.id,action,rows[0].id,"created");return NextResponse.json({item:rows[0]},{status:201})}
 if(action==="feedback"){if(!valid(b.type,["bug","enhancement","change","usability"])||!required(b.title,3,240)||!required(b.description,8,20000))bad("Provide type, title and description");const rows=await query("INSERT INTO feedback(reporter_id,tool_id,project_id,title,type,module,priority,description,expected,actual,steps) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *",[u.id,isUuid(b.tool_id)?b.tool_id:null,isUuid(b.project_id)?b.project_id:null,b.title.trim(),b.type,String(b.module||""),valid(b.priority,["low","medium","high","critical"])?b.priority:"medium",b.description.trim(),String(b.expected||""),String(b.actual||""),String(b.steps||"")]);await audit(u.id,"feedback",rows[0].id,"submitted");return NextResponse.json({item:rows[0]},{status:201})}
 if(action==="teamMember"){
 if(!isUuid(b.team_id)||!isUuid(b.user_id))bad("Select a team and employee");
 if(!management(u)){const owned=await query("SELECT 1 FROM teams WHERE id=$1 AND lead_id=$2",[b.team_id,u.id]);if(!owned.length)deny("Only authorized team lead can update members")}
 const rows=await query("INSERT INTO team_members(team_id,user_id,membership_role,active) VALUES($1,$2,$3,true) ON CONFLICT(team_id,user_id) DO UPDATE SET active=true,membership_role=EXCLUDED.membership_role RETURNING *",[b.team_id,b.user_id,b.membership_role==="lead"?"lead":"member"]);
 await audit(u.id,"team",b.team_id,"member_added");return NextResponse.json({item:rows[0]},{status:201});
 }
 if(action==="projectMember"){
 if(!isUuid(b.project_id)||!isUuid(b.user_id))bad("Select project and user");
 const project=await query("SELECT owner_id FROM projects WHERE id=$1",[b.project_id]);
 if(!project.length)bad("Project not found");if(!management(u)&&project[0].owner_id!==u.id)deny();
 const rows=await query("INSERT INTO project_members(project_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING *",[b.project_id,b.user_id]);
 await audit(u.id,"project",b.project_id,"member_added");return NextResponse.json({item:rows[0]||{ok:true}},{status:201});
 }
 if(action==="user"){
 if(!["super_admin","admin"].includes(u.role))deny("Only administrators can invite employees");
 if(!required(b.name,2,160)||!required(b.email,6,254))bad("Name and email required");
 if(!valid(b.role,["admin","manager","team_lead","member","viewer"]))bad("Invalid role");
 await inviteAccount(u.id,String(b.email),String(b.name).trim(),String(b.role));
 return NextResponse.json({ok:true,message:"Invitation email sent"},{status:201})
}
 bad("Unknown action");
 }catch(e){return err(e)}}
export async function PATCH(req:NextRequest){try{
 const u=await actor(),b=await req.json().catch(()=>bad("Invalid JSON"));
 if(b.action==="task"){if(!isUuid(b.id))bad();const t=await taskOrDeny(u,b.id);if(t.assignee_id!==u.id&&t.owner_id!==u.id&&!management(u)&&t.reviewer_id!==u.id)deny();
 const updates:string[]=[],params:unknown[]=[];const add=(name:string,value:unknown)=>{params.push(value);updates.push(name+"=$"+params.length)};
 if(b.status!==undefined){if(!valid(b.status,statuses))bad("Invalid status");if(t.status==="completed"&&b.status!=="in_process"&&!management(u))deny("Reopening requires authorization");
 if(b.status==="completed"){if(t.approval_mode!=="self"&&(t.reviewer_id!==u.id||t.assignee_id===u.id))deny("Independent assigned reviewer approval required");
 if(t.approval_mode!=="self"&&t.status!=="for_review")bad("Submit the task for review before approval");const unfinished=await query("SELECT 1 FROM tasks WHERE parent_id=$1 AND deleted_at IS NULL AND status NOT IN('completed','dead') LIMIT 1",[t.id]);if(unfinished.length)bad("Subtasks remain unfinished");add("completed_at",new Date().toISOString());add("progress",100)}
 if(b.status==="for_review"&&t.approval_mode==="self")bad("This task allows self-completion");
 if(b.status==="for_review"&&t.assignee_id!==u.id)deny("Only the assignee can submit for review");
 if(t.approval_mode!=="self"&&b.status==="completed"&&t.reviewer_id===t.assignee_id)deny("Self-review is prohibited");
 if(b.status==="dead"&&!lead(u))deny("Closure as Dead needs a team lead or manager");
 if(["blocked","on_hold","dead"].includes(b.status)&&!required(b.reason,2,1000))bad("Reason is mandatory");
 if(b.status==="blocked")add("blocked_reason",b.reason);if(b.status==="on_hold")add("hold_reason",b.reason);if(b.status==="dead")add("dead_reason",b.reason);
 add("status",b.status)}
 if(b.progress!==undefined){const n=Number(b.progress);if(!Number.isInteger(n)||n<0||n>100)bad("Progress must be 0–100");add("progress",n)}
 if(b.due_at!==undefined){if(!lead(u))deny("Deadline extension requires manager");add("due_at",b.due_at||null)}
 if(!updates.length)bad("Nothing to update");params.push(t.id);const rows=await query("UPDATE tasks SET "+updates.join(",")+",updated_at=now() WHERE id=$"+params.length+" RETURNING *",params);await audit(u.id,"task",t.id,"updated");return NextResponse.json({item:rows[0]})}
 if(["team","project","tool"].includes(String(b.action))){
  if(!isUuid(b.id)||!required(b.name,2,160))bad("Valid record ID and name required");
  const name=String(b.name).trim();
  if(b.action==="team"){
   if(!management(u))deny("Manager permission required to edit team");
   const leadId=b.lead_id?String(b.lead_id):null;
   if(leadId&&!isUuid(leadId))bad("Invalid team lead");
   if(leadId){const eligible=await query("SELECT id FROM users WHERE id=$1 AND active=true",[leadId]);if(!eligible.length)bad("Team lead must be active")}
   const updated=await query("UPDATE teams SET name=$1,lead_id=$2 WHERE id=$3 RETURNING *",[name,leadId,b.id]);
   if(!updated.length)bad("Team not found");
   await audit(u.id,"team",b.id,"updated");return NextResponse.json({item:updated[0]});
  }
  if(b.action==="project"){
   if(!lead(u))deny("Team lead permission required");
   const result=await query("UPDATE projects SET name=$1,description=$2 WHERE id=$3 AND archived_at IS NULL AND ($4::boolean OR created_by=$5 OR owner_id=$5) RETURNING *",[name,String(b.description||"").trim().slice(0,4000),b.id,management(u),u.id]);
   if(!result.length)deny("Project not found or not authorized");
   await audit(u.id,"project",b.id,"updated");return NextResponse.json({item:result[0]});
  }
  if(!lead(u))deny("Team lead permission required");
  const url=String(b.url||"").trim();
  if(url&&(!/^https:\/\//i.test(url)||url.length>500))bad("Tool link must be an HTTPS URL");
  const result=await query("UPDATE tools SET name=$1,description=$2,url=$3 WHERE id=$4 RETURNING *",[name,String(b.description||"").trim().slice(0,4000),url||null,b.id]);
  if(!result.length)bad("Tool not found");
  await audit(u.id,"tool",b.id,"updated");return NextResponse.json({item:result[0]});
 }
 if(b.action==="checklist"){if(!isUuid(b.id))bad("Invalid checklist");const items=await query("SELECT c.id,c.task_id,t.owner_id,t.assignee_id,t.visibility FROM task_checklist c JOIN tasks t ON t.id=c.task_id WHERE c.id=$1 AND t.deleted_at IS NULL",[b.id]);const item=items[0];if(!item)bad("Checklist item not found");await taskOrDeny(u,item.task_id);if(item.assignee_id!==u.id&&item.owner_id!==u.id&&!management(u))deny();const rows=await query("UPDATE task_checklist SET done=$1,completed_by=CASE WHEN $1 THEN $2::uuid ELSE NULL END WHERE id=$3 RETURNING *",[!!b.done,u.id,b.id]);await audit(u.id,"task",item.task_id,"checklist_updated");return NextResponse.json({item:rows[0]})}
 if(b.action==="feedback"){
 if(!lead(u)||!isUuid(b.id)||!valid(b.status,["submitted","triage","validated","handed_over","fix_delivered","retesting","closed","reopened","rejected"]))deny();
 const old=await query("SELECT id,status,reporter_id,project_id FROM feedback WHERE id=$1",[b.id]);if(!old.length)bad("Unknown feedback");
 const changes:Record<string,string[]>={submitted:["triage","rejected"],triage:["validated","rejected"],validated:["handed_over","rejected"],handed_over:["fix_delivered","reopened"],fix_delivered:["retesting"],retesting:["closed","reopened"],reopened:["triage","validated","handed_over"],closed:["reopened"],rejected:["reopened"]};
 if(!changes[String(old[0].status)]?.includes(String(b.status)))bad("Invalid feedback status transition");
 if(b.status==="handed_over"&&!management(u))deny("Manager approval required for developer handover");
 if(b.status==="closed"&&(!required(b.note,5,2000)||old[0].status!=="retesting"))bad("Retest evidence and a review note are required before closing");
 const rows=await query("UPDATE feedback SET status=$1,validated_by=$2,updated_at=now() WHERE id=$3 RETURNING *",[b.status,u.id,b.id]);
 await query("INSERT INTO feedback_history(feedback_id,actor_id,previous_status,next_status,notes) VALUES($1,$2,$3,$4,$5)",[b.id,u.id,old[0].status,b.status,String(b.note||"")]);await audit(u.id,"feedback",b.id,"status_updated");return NextResponse.json({item:rows[0]})
}
 bad("Unknown action");
 }catch(e){return err(e)}}


/** Explicit delete is restricted to unlinked records to preserve task, audit and UAT history.
 * Unlinked objects may be removed; linked ones return a clear conflict with their dependent count.
 */
export async function DELETE(req:NextRequest){try{
 const u=await actor();
 const origin=req.headers.get("origin");
 if(origin&&origin!==new URL(req.url).origin)return NextResponse.json({error:"Invalid request origin"},{status:403});
 const b=await req.json().catch(()=>bad("Invalid JSON"));
 if(!["task","team","project","tool"].includes(String(b.action))||!isUuid(b.id))bad("Invalid record");
 if(!required(b.confirmName,2,240))bad("Type the record name to confirm deletion");
 if(b.action==="task"){
  const task=await taskOrDeny(u,b.id);
  if(!management(u)&&task.creator_id!==u.id&&task.owner_id!==u.id)deny("Only the creator, owner or manager can delete a task");
  if(String(b.confirmName).trim()!==task.title.trim())bad("Confirmation title does not match");
  const children=await query<{total:string}>("SELECT count(*)::text AS total FROM tasks WHERE parent_id=$1 AND deleted_at IS NULL",[b.id]);
  if(Number(children[0]?.total||0)>0)return NextResponse.json({error:"Delete or resolve subtasks before deleting the parent task."},{status:409});
  const changed=await query("UPDATE tasks SET deleted_at=now(),updated_at=now() WHERE id=$1 AND deleted_at IS NULL RETURNING id",[b.id]);
  if(!changed.length)return NextResponse.json({error:"Task no longer exists"},{status:404});
  await audit(u.id,"task",b.id,"deleted");
  return NextResponse.json({ok:true,softDeleted:true});
 }
 const action=String(b.action);
 if(action==="team"&&!management(u))deny("Manager permission required to delete a team");
 if(action!=="team"&&!lead(u))deny("Team lead permission required to delete this record");
 const table=action==="team"?"teams":action==="project"?"projects":"tools";
 const found=await query<{id:string,name:string,created_by?:string,owner_id?:string}>("SELECT * FROM "+table+" WHERE id=$1",[b.id]);
 if(!found.length)return NextResponse.json({error:"Record no longer exists"},{status:404});
 const record=found[0];
 if(action==="project"&&!management(u)&&record.created_by!==u.id&&record.owner_id!==u.id)deny("Only project owners or managers may delete this project");
 if(record.name.trim()!==String(b.confirmName).trim())bad("Confirmation name does not match");
 const deps=action==="team"?[
  ["team_members","team_id"],["tasks","team_id"]
 ]:action==="project"?[
  ["project_members","project_id"],["project_tools","project_id"],["tasks","project_id"],["feedback","project_id"],["test_plans","project_id"]
 ]:[
  ["feedback","tool_id"],["project_tools","tool_id"],["release_versions","tool_id"]
 ];
 const linked:{source:string,count:number}[]=[];
 for(const [source,column] of deps){
  const count=await query<{total:string}>("SELECT count(*)::text AS total FROM "+source+" WHERE "+column+"=$1",[b.id]);
  if(Number(count[0]?.total||0)>0)linked.push({source,count:Number(count[0].total)});
 }
 if(linked.length)return NextResponse.json({error:"Cannot delete this record because it is linked to existing records. Remove or resolve its dependencies first.",dependencies:linked},{status:409});
 const deleted=await transaction(async client=>{
  const removed=await client.query("DELETE FROM "+table+" WHERE id=$1 RETURNING id",[b.id]);
  if(!removed.rows.length)return false;
  await client.query("INSERT INTO audit_log(actor_id,entity_type,entity_id,action,details) VALUES($1,$2,NULL,'deleted',$3::jsonb)",[u.id,action,JSON.stringify({id:b.id,name:record.name})]);
  return true;
 });
 if(!deleted)return NextResponse.json({error:"Record no longer exists"},{status:404});
 return NextResponse.json({ok:true});
 }catch(e){if(e&&typeof e==="object"&&"code" in e&&e.code==="23503")return NextResponse.json({error:"This record is linked to other data and cannot be deleted."},{status:409});return err(e)}}
