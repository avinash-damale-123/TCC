import {Pool,QueryResultRow} from "pg";
const url=process.env.DATABASE_URL;
const globalForDb=globalThis as unknown as {tccPool?:Pool};
export function pool(){if(!url)throw new Error("DATABASE_URL is missing. Set it in Vercel environment variables.");return globalForDb.tccPool??(globalForDb.tccPool=new Pool({connectionString:url,max:5,ssl:url.includes("localhost")?false:{rejectUnauthorized:true}}));}
export async function query<T extends QueryResultRow=QueryResultRow>(text:string,values:unknown[]=[]):Promise<T[]>{const result=await pool().query<T>(text,values);return result.rows;}
export async function transaction<T>(run:(client:import("pg").PoolClient)=>Promise<T>):Promise<T>{const client=await pool().connect();try{await client.query("BEGIN");const result=await run(client);await client.query("COMMIT");return result;}catch(e){await client.query("ROLLBACK");throw e;}finally{client.release()}}
