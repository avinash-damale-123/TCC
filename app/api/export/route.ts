import {NextRequest,NextResponse} from "next/server";
import {actor,err,management} from "@/lib/security";
import {query} from "@/lib/db";
const csvCell=(value:unknown)=>{let s=value==null?"":String(value);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
export async function GET(req:NextRequest){
 try{const u=await actor(),kind=new URL(req.url).searchParams.get("kind");
 if(kind!=="tasks"&&kind!=="feedback")return NextResponse.json({error:"Invalid export type"},{status:400});
 let rows:Record<string,unknown>[]=[];
 let columns:string[]=[];
 if(kind==="tasks"){
 columns=["task_no","title","type","priority","status","visibility","assignee","project","due_at","created_at"];
 rows=await query("SELECT t.task_no,t.title,t.type,t.priority,t.status,t.visibility,a.name AS assignee,p.name AS project,t.due_at,t.created_at FROM tasks t LEFT JOIN users a ON a.id=t.assignee_id LEFT JOIN projects p ON p.id=t.project_id WHERE t.deleted_at IS NULL AND ((t.visibility='personal' AND t.creator_id=$1) OR (t.visibility<>'personal' AND ($2::boolean OR t.creator_id=$1 OR t.owner_id=$1 OR t.assignee_id=$1 OR t.reviewer_id=$1 OR t.visibility='all' OR EXISTS(SELECT 1 FROM task_collaborators c WHERE c.task_id=t.id AND c.user_id=$1) OR (t.visibility='team' AND EXISTS(SELECT 1 FROM team_members m WHERE m.team_id=t.team_id AND m.user_id=$1 AND m.active)) OR (t.visibility='project' AND EXISTS(SELECT 1 FROM project_members pm WHERE pm.project_id=t.project_id AND pm.user_id=$1))))) ORDER BY t.created_at DESC LIMIT 10000",[u.id,management(u)]);
 }else{
 columns=["title","type","priority","status","module","description","expected","actual","created_at"];
 rows=await query("SELECT title,type,priority,status,module,description,expected,actual,created_at FROM feedback f WHERE f.reporter_id=$1 OR $2::boolean OR EXISTS(SELECT 1 FROM project_members p WHERE p.project_id=f.project_id AND p.user_id=$1) ORDER BY created_at DESC LIMIT 10000",[u.id,management(u)]);
 }
 const data=[columns.join(","),...rows.map(r=>columns.map(c=>csvCell(r[c])).join(","))].join("\r\n");
 return new NextResponse("\uFEFF"+data,{headers:{"content-type":"text/csv; charset=utf-8","content-disposition":"attachment; filename=tcc-"+kind+".csv","cache-control":"private, no-store","x-content-type-options":"nosniff"}});
 }catch(e){return err(e)}
}