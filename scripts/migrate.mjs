import fs from "node:fs";
import pg from "pg";
const url=process.env.DATABASE_URL;
if(!url)throw new Error("DATABASE_URL missing");
const client=new pg.Client({connectionString:url,ssl:url.includes("localhost")?false:{rejectUnauthorized:true}});
await client.connect();
try{await client.query(fs.readFileSync(new URL("../db/001_init.sql",import.meta.url),"utf8"));console.log("TCC schema migration completed");}finally{await client.end()}
