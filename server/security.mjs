import {randomBytes,createHash,createHmac,timingSafeEqual,scrypt as scryptCallback,createCipheriv,createDecipheriv} from 'node:crypto';
import {promisify} from 'node:util';
const scrypt=promisify(scryptCallback);
export const token=()=>randomBytes(32).toString('base64url');
export const hash=value=>createHash('sha256').update(value).digest('hex');
export const safeEqual=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&timingSafeEqual(x,y);};
export async function hashPassword(password){
 if(typeof password!=='string'||password.length<14||password.length>128)throw new Error('Password must contain 14–128 characters.');
 const salt=randomBytes(16).toString('hex');
 const key=await scrypt(password,salt,64,{N:131072,r:8,p:1,maxmem:256*1024*1024});
 return `scrypt$131072$8$1$${salt}$${key.toString('hex')}`;
}
export async function verifyPassword(password,stored){
 if(typeof password!=='string'||password.length>128)return false;
 const [,n,r,p,salt,key]=stored.split('$');
 if(!salt||!key)return false;
 const result=await scrypt(password,salt,64,{N:Number(n),r:Number(r),p:Number(p),maxmem:256*1024*1024});
 return safeEqual(result.toString('hex'),key);
}
export function seal(value,key){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 const data=Buffer.concat([cipher.update(String(value),'utf8'),cipher.final()]);
 return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64url');
}
export function unseal(value,key){const data=Buffer.from(value,'base64url');const cipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12));cipher.setAuthTag(data.subarray(12,28));return Buffer.concat([cipher.update(data.subarray(28)),cipher.final()]).toString('utf8');}
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(bytes){let value=0,bits=0,out='';for(const b of bytes){value=(value<<8)|b;bits+=8;while(bits>=5){out+=alphabet[(value>>>(bits-5))&31];bits-=5;}}if(bits)out+=alphabet[(value<<(5-bits))&31];return out;}
function decode32(secret){let value=0,bits=0,out=[];for(const char of secret){const n=alphabet.indexOf(char);if(n<0)throw new Error('Invalid TOTP secret');value=(value<<5)|n;bits+=5;if(bits>=8){out.push((value>>>(bits-8))&255);bits-=8;}}return Buffer.from(out);}
export const newTotpSecret=()=>base32(randomBytes(20));
export function totp(secret,counter=Math.floor(Date.now()/30000),digits=6,algorithm='sha1'){
 const data=Buffer.alloc(8);data.writeBigUInt64BE(BigInt(counter));const digest=createHmac(algorithm,decode32(secret)).update(data).digest();const offset=digest.at(-1)&15;return String((digest.readUInt32BE(offset)&0x7fffffff)%(10**digits)).padStart(digits,'0');
}
export function verifyTotp(secret,code,lastCounter=-1,now=Date.now()){
 if(typeof code!=='string'||!/^\d{6}$/.test(code))return null;
 const current=Math.floor(now/30000);
 for(const offset of [-1,0,1]){const counter=current+offset;if(counter>lastCounter&&safeEqual(totp(secret,counter),code))return counter;}
 return null;
}
export function signedToken(key,now=Date.now()){const payload=now+'.'+token();return payload+'.'+createHmac('sha256',key).update(payload).digest('base64url');}
export function verifySigned(value,key,minAge=0,now=Date.now()){
 if(typeof value!=='string'||value.length>200)return false;
 const parts=value.split('.');if(parts.length!==3)return false;
 const at=Number(parts[0]),age=now-at;
 return Number.isFinite(at)&&age>=minAge&&age<=3600000&&safeEqual(createHmac('sha256',key).update(parts[0]+'.'+parts[1]).digest('base64url'),parts[2]);
}
export const ipKey=(address,key)=>createHmac('sha256',key).update(address).digest('hex');
