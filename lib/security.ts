import {NextResponse} from "next/server";
import {currentUser} from "./auth";
export type User={id:string,email:string,name:string,role:string,active:boolean};
export const management=(u:User)=>["super_admin","admin","manager"].includes(u.role);
export const lead=(u:User)=>management(u)||u.role==="team_lead";
export async function actor(){const u=await currentUser();if(!u)throw Object.assign(new Error("Sign in required"),{status:401});return u;}
export const err=(e:unknown)=>{const error=e as {status?:number,message?:string};const status=error.status&&error.status>=400&&error.status<500?error.status:500;return NextResponse.json({error:status===500?"Server error. Check application configuration and logs.":error.message},{status});};
export const deny=(msg="Not authorized")=>{throw Object.assign(new Error(msg),{status:403})};
export const bad=(msg="Invalid request")=>{throw Object.assign(new Error(msg),{status:400})};
export const isUuid=(v:unknown)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
