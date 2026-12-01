import {NextRequest,NextResponse} from "next/server";
import {actor,err,bad,deny,lead,management,isUuid} from "@/lib/security";
import {query} from "@/lib/db";
const allowed=async(user:{id:string,role:string},planId:string)=>{
 const rows=await query("SELECT tp.id FROM test_plans tp LEFT JOIN projects p ON p.id=tp.project_id WHERE tp.id=$1 AND ($2::boolean OR tp.created_by=$3 OR p.owner_id=$3 OR EXISTS(SELECT 1 FROM project_members pm WHERE pm.project_id=p.id AND pm.user_id=$3))",[planId,management({...user,active:true,email:"",name:""}),user.id]);return rows.length>0;
};
async function log(actor:string,type:string,id:string,act:string){await query("INSERT INTO audit_log(actor_id,entity_type,entity_id,action) VALUES($1,$2,$3,$4)",[actor,type,id,act])}
export async function GET(req:NextRequest){try{
 const u=await actor();const key=new URL(req.url).searchParams.get("kind")||"plans";
 if(key==="plans"){const rows=await query("SELECT t.*,p.name AS project_name FROM test_plans t LEFT JOIN projects p ON p.id=t.project_id WHERE $1::boolean OR t.created_by=$2 OR p.owner_id=$2 OR EXISTS(SELECT 1 FROM project_members m WHERE m.project_id=t.project_id AND m.user_id=$2) ORDER BY t.created_at DESC LIMIT 150",[management(u),u.id]);return NextResponse.json({items:rows})}
 const id=new URL(req.url).searchParams.get("plan_id");if(!isUuid(id)||!(await allowed(u,id!)))deny("Plan access required");
 if(key==="cases")return NextResponse.json({items:await query("SELECT * FROM test_cases WHERE plan_id=$1 ORDER BY title LIMIT 500",[id])});
 if(key==="cycles")return NextResponse.json({items:await query("SELECT * FROM test_cycles WHERE plan_id=$1 ORDER BY created_at DESC LIMIT 200",[id])});
 if(key==="executions")return NextResponse.json({items:await query("SELECT e.*,c.title AS case_title,cy.name AS cycle_name,u.name AS tester_name FROM test_executions e JOIN test_cycles cy ON cy.id=e.cycle_id JOIN test_cases c ON c.id=e.case_id LEFT JOIN users u ON u.id=e.tester_id WHERE cy.plan_id=$1 ORDER BY e.executed_at DESC LIMIT 500",[id])});
 bad("Unknown UAT resource");
 }catch(e){return err(e)}}
export async function POST(req:NextRequest){try{
 const u=await actor(),b=await req.json().catch(()=>bad("Invalid JSON")),action=b.action;
 if(action==="plan"){if(!lead(u)||typeof b.name!=="string"||b.name.trim().length<3)bad("Authorized lead and name required");const projectId=isUuid(b.project_id)?b.project_id:null;if(projectId&&!management(u)){const p=await query("SELECT 1 FROM projects WHERE id=$1 AND owner_id=$2",[projectId,u.id]);if(!p.length)deny("Project ownership required")};const rows=await query("INSERT INTO test_plans(project_id,name,created_by) VALUES($1,$2,$3) RETURNING *",[projectId,b.name.trim(),u.id]);await log(u.id,"uat_plan",rows[0].id,"created");return NextResponse.json({item:rows[0]},{status:201})}
 if(!isUuid(b.plan_id)||!(await allowed(u,b.plan_id)))deny();
 if(action==="case"){if(!lead(u)||typeof b.title!=="string"||b.title.trim().length<3)bad();const rows=await query("INSERT INTO test_cases(plan_id,title,steps,expected) VALUES($1,$2,$3,$4) RETURNING *",[b.plan_id,b.title.trim(),String(b.steps||""),String(b.expected||"")]);await log(u.id,"uat_case",rows[0].id,"created");return NextResponse.json({item:rows[0]},{status:201})}
 if(action==="cycle"){if(!lead(u)||typeof b.name!=="string"||b.name.trim().length<3)bad();const rows=await query("INSERT INTO test_cycles(plan_id,name,environment) VALUES($1,$2,$3) RETURNING *",[b.plan_id,b.name.trim(),String(b.environment||"Preview")]);await log(u.id,"uat_cycle",rows[0].id,"created");return NextResponse.json({item:rows[0]},{status:201})}
 if(action==="execute"){if(!isUuid(b.cycle_id)||!isUuid(b.case_id)||!["pass","fail","blocked","not_run"].includes(b.result))bad("Invalid execution");const valid=await query("SELECT 1 FROM test_cases c JOIN test_cycles cy ON cy.plan_id=c.plan_id WHERE c.id=$1 AND cy.id=$2 AND c.plan_id=$3",[b.case_id,b.cycle_id,b.plan_id]);if(!valid.length)bad("Test case and cycle must belong to the same plan");const rows=await query("INSERT INTO test_executions(cycle_id,case_id,tester_id,result,notes,executed_at) VALUES($1,$2,$3,$4,$5,now()) RETURNING *",[b.cycle_id,b.case_id,u.id,b.result,String(b.notes||"")]);await log(u.id,"uat_execution",rows[0].id,"recorded");return NextResponse.json({item:rows[0]},{status:201})}
 bad("Unknown UAT action");
 }catch(e){return err(e)}}
