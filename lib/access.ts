import {query} from "./db";
import {User,management,lead,deny} from "./security";
export type TaskRow={id:string,creator_id:string,owner_id:string,assignee_id:string|null,reviewer_id:string|null,team_id:string|null,project_id:string|null,visibility:string,approval_mode:string,status:string,title:string};
export async function canSeeTask(u:User,t:TaskRow):Promise<boolean>{
 if(t.visibility==="personal")return t.creator_id===u.id;
 if(management(u))return true;
 if([t.creator_id,t.owner_id,t.assignee_id,t.reviewer_id].includes(u.id))return true;
 const shared=await query("SELECT 1 FROM task_collaborators WHERE task_id=$1 AND user_id=$2",[t.id,u.id]);if(shared.length)return true;
 if(t.visibility==="team"&&t.team_id){const m=await query("SELECT 1 FROM team_members WHERE team_id=$1 AND user_id=$2 AND active=true",[t.team_id,u.id]);if(m.length)return true;}
 if(t.visibility==="project"&&t.project_id){const p=await query("SELECT 1 FROM project_members WHERE project_id=$1 AND user_id=$2",[t.project_id,u.id]);if(p.length)return true;}
 return false;
}
export async function canAssign(u:User,userId:string,teamId:string|null){if(userId===u.id)return true;if(management(u))return true;if(!lead(u)||!teamId)return false;const own=await query("SELECT 1 FROM teams WHERE id=$1 AND lead_id=$2 UNION SELECT 1 FROM team_members WHERE team_id=$1 AND user_id=$2 AND membership_role='lead' AND active=true",[teamId,u.id]);if(!own.length)return false;const target=await query("SELECT 1 FROM team_members WHERE team_id=$1 AND user_id=$2 AND active=true",[teamId,userId]);return target.length>0}
export async function taskOrDeny(u:User,id:string){const rows=await query<TaskRow>("SELECT * FROM tasks WHERE id=$1 AND deleted_at IS NULL",[id]);if(!rows.length)throw Object.assign(new Error("Task not found"),{status:404});if(!(await canSeeTask(u,rows[0])))deny();return rows[0]}
