import {randomBytes,scrypt as scryptCallback,timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
const scrypt=promisify(scryptCallback);
export function validatePassword(p:string){return typeof p==="string"&&p.length>=12&&p.length<=128&&/[A-Z]/.test(p)&&/[a-z]/.test(p)&&/\d/.test(p)&&/[^A-Za-z0-9]/.test(p)}
export async function hashPassword(p:string):Promise<string>{
 if(!validatePassword(p))throw new Error("Password needs 12+ characters, uppercase, lowercase, number and symbol");
 const salt=randomBytes(16).toString("hex");
 const hash=await scrypt(p,salt,64) as Buffer;
 return "scrypt$"+salt+"$"+hash.toString("hex");
}
export async function verifyPassword(p:string,encoded:string):Promise<boolean>{
 if(typeof p!=="string"||p.length>128||!encoded?.startsWith("scrypt$"))return false;
 const parts=encoded.split("$");
 if(parts.length!==3||!/^[0-9a-f]{32}$/.test(parts[1])||!/^[0-9a-f]{128}$/.test(parts[2]))return false;
 const actual=await scrypt(p,parts[1],64) as Buffer;
 return timingSafeEqual(Buffer.from(parts[2],"hex"),actual);
}
