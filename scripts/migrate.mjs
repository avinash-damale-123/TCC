import fs from "node:fs";
import path from "node:path";
import pg from "pg";
const url=process.env.DATABASE_URL;
if(!url)throw new Error("DATABASE_URL is missing");
const db=new pg.Client({connectionString:url,ssl:url.includes("localhost")?false:{rejectUnauthorized:true}});
await db.connect();
try{
  await db.query("SELECT pg_advisory_lock(717171)");
  await db.query("CREATE TABLE IF NOT EXISTS schema_migrations(filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
  const dir=new URL("../db/",import.meta.url);
  const files=fs.readdirSync(dir).filter(x=>/^\d+_.*\.sql$/.test(x)).sort();
  for(const file of files){
    const found=await db.query("SELECT 1 FROM schema_migrations WHERE filename=$1",[file]);
    if(found.rowCount){console.log("Already applied:",file);continue}
    await db.query("BEGIN");
    try{
      await db.query(fs.readFileSync(new URL(file,dir),"utf8"));
      await db.query("INSERT INTO schema_migrations(filename) VALUES($1)",[file]);
      await db.query("COMMIT");
      console.log("Applied:",file);
    }catch(err){await db.query("ROLLBACK");throw err}
  }
}finally{await db.query("SELECT pg_advisory_unlock(717171)").catch(()=>{});await db.end()}
