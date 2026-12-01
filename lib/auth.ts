import {getServerSession,type NextAuthOptions} from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import {query} from "./db";
import {rateLimit,allowedEmail,validEmail} from "./account";
import {verifyPassword} from "./password";

const googleEnabled=Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
type StoredUser={id:string,email:string,name:string,password_hash:string|null,password_version:number,active:boolean,email_verified_at:string|null,google_subject:string|null};
export const authOptions:NextAuthOptions={
 providers:[
  CredentialsProvider({
   name:"TCC email and password",
   credentials:{email:{label:"Work email",type:"email"},password:{label:"Password",type:"password"}},
   async authorize(credentials){
    const email=credentials?.email?.trim().toLowerCase(),password=credentials?.password||"";
    if(!validEmail(email)||password.length<1||password.length>128)return null;
    if(!allowedEmail(email)||!(await rateLimit("login",email,7,15)))return null;
    const users=await query<StoredUser>("SELECT id,email,name,password_hash,password_version,active,email_verified_at,google_subject FROM users WHERE email=$1",[email]);
    const user=users[0];
    if(!user?.active||!user.email_verified_at||!user.password_hash||!(await verifyPassword(password,user.password_hash)))return null;
    return {id:user.id,email:user.email,name:user.name,version:user.password_version};
   }
  }),
  ...(googleEnabled?[GoogleProvider({
   clientId:process.env.GOOGLE_CLIENT_ID!,
   clientSecret:process.env.GOOGLE_CLIENT_SECRET!,
   authorization:{params:{prompt:"select_account"}}
  })]:[])
 ],
 session:{strategy:"jwt",maxAge:8*60*60},
 pages:{signIn:"/login"},
 callbacks:{
  async signIn({account,profile,user}){
   if(account?.provider!=="google")return true;
   const p=profile as {email_verified?:boolean,email?:string,sub?:string}|undefined;
   const email=p?.email?.trim().toLowerCase(),subject=account.providerAccountId;
   if(!p?.email_verified||!validEmail(email)||!allowedEmail(email)||!subject||p.sub!==subject||user.email?.trim().toLowerCase()!==email)return false;
   // Never let a second Google identity claim an email or the same identity claim two addresses.
   const claims=await query<StoredUser>("SELECT id,email,name,password_hash,password_version,active,email_verified_at,google_subject FROM users WHERE email=$1 OR google_subject=$2",[email,subject]);
   if(claims.some(x=>x.email!==email||x.google_subject&&x.google_subject!==subject))return false;
   const requests=await query<{google_subject:string}>("SELECT google_subject FROM google_registration_requests WHERE email=$1 OR google_subject=$2",[email,subject]);
   if(requests.some(x=>x.google_subject!==subject))return false;
   // An existing ACTIVE, verified TCC employee already has administrator-approved access.
   // Linking Google here cannot activate a pending employee.
   if(claims[0]?.active&&claims[0].email_verified_at&&!claims[0].google_subject){
    await query("UPDATE users SET google_subject=$1 WHERE id=$2 AND google_subject IS NULL AND active=true AND email_verified_at IS NOT NULL",[subject,claims[0].id]);
   }
   return true;
  },
  async jwt({token,user,account}){
   if(account?.provider==="google"&&user){
    token.authMethod="google";
    token.googleSubject=account.providerAccountId;
    token.email=user.email?.trim().toLowerCase()||null;
    token.userId=null;
    token.authVersion=null;
   }else if(user&&account?.provider==="credentials"){
    token.authMethod="credentials";
    token.userId=user.id;
    token.authVersion=(user as typeof user & {version:number}).version;
    token.email=user.email;
    token.googleSubject=null;
   }
   if(!validEmail(token.email))return {...token,email:null,userId:null};
   if(token.authMethod==="google"){
    const rows=await query<StoredUser>("SELECT id,email,name,password_hash,password_version,active,email_verified_at,google_subject FROM users WHERE email=$1",[token.email.toLowerCase()]);
    const existing=rows[0];
    if(existing&&existing.google_subject&&existing.google_subject!==token.googleSubject)return {...token,email:null,userId:null,googleSubject:null};
    token.userId=existing?.active&&existing.email_verified_at&&existing.google_subject===token.googleSubject?existing.id:null;
    return token;
   }
   if(token.authMethod!=="credentials"||!token.userId)return {...token,email:null,userId:null};
   const rows=await query<StoredUser>("SELECT id,email,name,password_hash,password_version,active,email_verified_at,google_subject FROM users WHERE id=$1",[token.userId]);
   if(!rows[0]?.active||!rows[0].email_verified_at||!rows[0].password_hash||rows[0].password_version!==token.authVersion)return {...token,email:null,userId:null};
   return token;
  },
  async session({session,token}){
   if(session.user)session.user.email=typeof token.email==="string"?token.email:null;
   const custom=session as typeof session & {authMethod?:string,googleSubject?:string};
   custom.authMethod=token.authMethod==="google"?"google":"credentials";
   if(token.authMethod==="google"&&typeof token.googleSubject==="string")custom.googleSubject=token.googleSubject;
   return custom;
  }
 },
 secret:process.env.NEXTAUTH_SECRET
};
export async function currentUser(){
 const session=await getServerSession(authOptions);
 const email=session?.user?.email?.toLowerCase();if(!email)return null;
 const authMethod=(session as typeof session & {authMethod?:string,googleSubject?:string}).authMethod;
 const googleSubject=(session as typeof session & {googleSubject?:string}).googleSubject;
 if(authMethod==="google"&&!googleSubject)return null;
 const users=await query<{id:string,email:string,name:string,role:string,active:boolean}>(
  "SELECT id,email,name,role,active FROM users WHERE email=$1 AND active=true AND email_verified_at IS NOT NULL AND "+(authMethod==="google"?"google_subject=$2":"password_hash IS NOT NULL"),
  authMethod==="google"?[email,googleSubject]:[email]);
 return users[0]||null;
}
