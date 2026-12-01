import {getServerSession,NextAuthOptions} from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import {query} from "./db";
export const authOptions:NextAuthOptions={
  providers:[GoogleProvider({clientId:process.env.GOOGLE_CLIENT_ID||"",clientSecret:process.env.GOOGLE_CLIENT_SECRET||""})],
  session:{strategy:"jwt",maxAge:8*60*60},pages:{signIn:"/login"},
  callbacks:{
    async signIn({user,account}){if(account?.provider!=="google")return false;const email=user.email?.trim().toLowerCase();if(!email)return false;const admins=(process.env.ADMIN_EMAILS||"").toLowerCase().split(",").map(s=>s.trim()).filter(Boolean);const domain=process.env.ALLOWED_DOMAIN?.toLowerCase();if(domain&&!email.endsWith("@"+domain)&&!admins.includes(email))return false;
      const rows=await query<{id:string,active:boolean,role:string}>("SELECT id,active,role FROM users WHERE email=$1",[email]);if(rows.length){return !!rows[0].active}
      if(!admins.includes(email))return false;
      await query("INSERT INTO users(email,name,role,active) VALUES($1,$2,'super_admin',true) ON CONFLICT(email) DO NOTHING",[email,user.name||email]);return true;
    },
    async jwt({token}){return token},
    async session({session}){return session}
  },secret:process.env.NEXTAUTH_SECRET
};
export async function currentUser(){const session=await getServerSession(authOptions);const email=session?.user?.email?.toLowerCase();if(!email)return null;const users=await query<{id:string,email:string,name:string,role:string,active:boolean}>("SELECT id,email,name,role,active FROM users WHERE email=$1",[email]);const u=users[0];return u?.active?u:null;}
