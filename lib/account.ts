import "server-only";
import {createHash,randomBytes} from "node:crypto";
import {query,transaction} from "./db";
import {sendAccountEmail} from "./mailer";
const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
const normalize=(s:string)=>s.trim().toLowerCase();
export function validEmail(value:unknown):value is string{return typeof value==="string"&&value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())}
export function allowedEmail(email:string){
 const domain=process.env.ALLOWED_DOMAIN?.trim().toLowerCase();
 if(!domain)throw new Error("ALLOWED_DOMAIN missing");
 return normalize(email).endsWith("@"+domain);
}
export async function rateLimit(category:string,identity:string,max:number,minutes:number){
 const bucket=digest(category+":"+normalize(identity));
 const rows=await query<{attempts:number}>(
  "INSERT INTO auth_rate_limits(bucket,attempts,window_start) VALUES($1,1,now()) "+
  "ON CONFLICT(bucket) DO UPDATE SET "+
  "attempts=CASE WHEN auth_rate_limits.window_start<now()-($2::integer*interval '1 minute') THEN 1 ELSE auth_rate_limits.attempts+1 END,"+
  "window_start=CASE WHEN auth_rate_limits.window_start<now()-($2::integer*interval '1 minute') THEN now() ELSE auth_rate_limits.window_start END "+
  "RETURNING attempts",[bucket,minutes]);
 return rows[0].attempts<=max;
}
async function issueToken(userId:string,email:string,purpose:"invite"|"reset"){
 const token=randomBytes(32).toString("hex"),hash=digest(token);
 await transaction(async c=>{
  await c.query("UPDATE auth_tokens SET used_at=now() WHERE user_id=$1 AND purpose=$2 AND used_at IS NULL",[userId,purpose]);
  await c.query("INSERT INTO auth_tokens(user_id,token_hash,purpose,expires_at) VALUES($1,$2,$3,now()+$4::interval)",[userId,hash,purpose,purpose==="invite"?"24 hours":"30 minutes"]);
 });
 try{await sendAccountEmail(email,purpose,token)}
 catch(e){await query("UPDATE auth_tokens SET used_at=now() WHERE token_hash=$1",[hash]);throw e}
}
export async function inviteAccount(byId:string|null,emailInput:string,name:string,role:string){
 const email=normalize(emailInput);
 if(!allowedEmail(email))throw Object.assign(new Error("Workspace email required"),{status:400});
 const user=await transaction(async c=>{
  const found=await c.query<{id:string,email_verified_at:string|null}>("SELECT id,email_verified_at FROM users WHERE email=$1 FOR UPDATE",[email]);
  if(found.rows[0]?.email_verified_at)throw Object.assign(new Error("Account is active; use password reset"),{status:409});
  if(found.rows.length)return found.rows[0];
  const result=await c.query<{id:string}>("INSERT INTO users(email,name,role,active) VALUES($1,$2,$3,false) RETURNING id",[email,name,role]);
  return {id:result.rows[0].id,email_verified_at:null};
 });
 await issueToken(user.id,email,"invite");
 if(byId)await query("INSERT INTO audit_log(actor_id,entity_type,entity_id,action) VALUES($1,'user',$2,'invited')",[byId,user.id]);
}
export async function requestPasswordReset(email:string){
 const normalized=normalize(email);
 if(!validEmail(normalized)||!allowedEmail(normalized))return;
 const rows=await query<{id:string}>("SELECT id FROM users WHERE email=$1 AND active=true AND email_verified_at IS NOT NULL AND password_hash IS NOT NULL",[normalized]);
 if(rows.length)await issueToken(rows[0].id,normalized,"reset");
}
export async function redeemToken(token:string,passwordHash:string){
 if(!/^[0-9a-f]{64}$/.test(token))throw Object.assign(new Error("Invalid or expired link"),{status:400});
 return transaction(async c=>{
  const r=await c.query<{id:string,user_id:string,purpose:string}>(
   "SELECT t.id,t.user_id,t.purpose FROM auth_tokens t WHERE t.token_hash=$1 AND t.used_at IS NULL AND t.expires_at>now() FOR UPDATE",[digest(token)]);
  const found=r.rows[0];
  if(!found)throw Object.assign(new Error("Invalid or expired link"),{status:400});
  await c.query("UPDATE auth_tokens SET used_at=now() WHERE id=$1",[found.id]);
  await c.query("UPDATE users SET password_hash=$1,email_verified_at=COALESCE(email_verified_at,now()),active=true,password_version=password_version+1,password_changed_at=now() WHERE id=$2",[passwordHash,found.user_id]);
  await c.query("UPDATE auth_tokens SET used_at=now() WHERE user_id=$1 AND used_at IS NULL",[found.user_id]);
  await c.query("INSERT INTO audit_log(actor_id,entity_type,entity_id,action) VALUES($1,'user',$1,$2)",[found.user_id,found.purpose==="reset"?"password_reset":"activated"]);
  return {ok:true};
 });
}
