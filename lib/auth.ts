import {getServerSession,type NextAuthOptions} from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import {query} from "./db";
import {rateLimit,allowedEmail,validEmail} from "./account";
import {verifyPassword} from "./password";
export const authOptions:NextAuthOptions={
 providers:[CredentialsProvider({
  name:"TCC email and password",
  credentials:{email:{label:"Work email",type:"email"},password:{label:"Password",type:"password"}},
  async authorize(credentials){
   const email=credentials?.email?.trim().toLowerCase(),password=credentials?.password||"";
   if(!validEmail(email)||password.length<1||password.length>128)return null;
   if(!allowedEmail(email)||!(await rateLimit("login",email,7,15)))return null;
   const users=await query<{id:string,email:string,name:string,password_hash:string|null,password_version:number}>(
    "SELECT id,email,name,password_hash,password_version FROM users WHERE email=$1 AND active=true AND email_verified_at IS NOT NULL",[email]);
   const u=users[0];
   if(!u?.password_hash||!(await verifyPassword(password,u.password_hash)))return null;
   return {id:u.id,email:u.email,name:u.name,version:u.password_version};
  }
 })],
 session:{strategy:"jwt",maxAge:8*60*60},
 pages:{signIn:"/login"},
 callbacks:{
  async jwt({token,user}){
   if(user){token.userId=user.id;token.authVersion=(user as typeof user & {version:number}).version;token.email=user.email}
   if(!token.userId)return {...token,userId:null,email:null};
   const users=await query<{password_version:number}>("SELECT password_version FROM users WHERE id=$1 AND active=true AND email_verified_at IS NOT NULL AND password_hash IS NOT NULL",[token.userId]);
   if(!users.length||users[0].password_version!==token.authVersion)return {...token,userId:null,email:null};
   return token;
  },
  async session({session,token}){if(session.user)session.user.email=token.userId?String(token.email):null;return session}
 },
 secret:process.env.NEXTAUTH_SECRET
};
export async function currentUser(){
 const session=await getServerSession(authOptions);
 const email=session?.user?.email?.toLowerCase();if(!email)return null;
 const users=await query<{id:string,email:string,name:string,role:string,active:boolean}>("SELECT id,email,name,role,active FROM users WHERE email=$1 AND email_verified_at IS NOT NULL AND password_hash IS NOT NULL",[email]);
 const u=users[0];return u?.active?u:null;
}
