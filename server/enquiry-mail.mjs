import {randomUUID} from 'node:crypto';
import {unseal} from './security.mjs';
import {categories} from '../src/catalog.mjs';
export const SALES_EMAIL='sales@vertexglobals.in';
export function mailConfiguration(env=process.env){
 const apiKey=env.RESEND_API_KEY?.trim()||'',from=env.ENQUIRY_MAIL_FROM?.trim()||'';
 if(Boolean(apiKey)!==Boolean(from))throw new Error('Set both RESEND_API_KEY and ENQUIRY_MAIL_FROM.');
 if(from&&!/^website@[a-z0-9.-]+\.vertexglobals\.in$/.test(from))throw new Error('ENQUIRY_MAIL_FROM must be website@<verified-subdomain>.vertexglobals.in.');
 return {apiKey,from,enabled:Boolean(apiKey&&from)};
}
export function enquiryMessage(id,data,from){
 const names=new Map(categories.map(c=>[c.id,c.name]));
 const text=[`Website trade enquiry: ${id}`,'',`Name: ${data.name}`,`Company: ${data.company}`,`Email: ${data.email}`,`Destination country: ${data.country}`,'',...data.items.flatMap(item=>[names.get(item.id)||item.id,`Quantity: ${item.quantity} ${item.unit}`,`Specification: ${item.specification||'To be discussed'}`,`Packaging: ${item.packaging||'To be discussed'}`,'']),`Port or delivery location: ${data.destination||'To be discussed'}`,`Required timeline: ${data.timeline||'To be discussed'}`,`Additional requirements: ${data.message||'None provided'}`,'','This is an enquiry, not an order or payment confirmation. Reply to this email to contact the buyer.'].join('\n');
 return {from:`Vertex Global Website <${from}>`,to:[SALES_EMAIL],reply_to:data.email,subject:`New trade enquiry | ${id}`,text};
}
// Schema lives in managed-store, so both backups and remote migrations include it.
export async function createEnquiryMailer({store,key,mail,fetchImpl=globalThis.fetch,now=Date.now}){
 const db=store.db,worker=randomUUID();let busy=false,closed=false;
 async function enqueue(id){await db.prepare('INSERT INTO enquiry_mail_outbox(enquiry_id,next_attempt) VALUES(?,?)').run(id,now());}
 async function drain(){
  if(closed||busy||!mail?.enabled)return;
  busy=true;
  try{
   const rows=await db.prepare("SELECT enquiry_id FROM enquiry_mail_outbox WHERE status='pending' AND next_attempt<=? AND lease_until<=? ORDER BY next_attempt LIMIT 5").all(now(),now());
   for(const entry of rows){
    if(closed)break;
    const time=now();
    const row=await db.prepare("UPDATE enquiry_mail_outbox SET lease_until=?,lease_owner=? WHERE enquiry_id=? AND status='pending' AND next_attempt<=? AND lease_until<=? RETURNING *").get(time+30000,worker,entry.enquiry_id,time,time);
    if(!row)continue;
    if(row.first_attempt!==null&&time-row.first_attempt>=23*3600000){await db.prepare("UPDATE enquiry_mail_outbox SET status='review',last_code='retry_window_expired',lease_until=0,lease_owner=NULL WHERE enquiry_id=? AND lease_owner=?").run(row.enquiry_id,worker);await store.log(null,'enquiry_mail_review',row.enquiry_id);continue;}
    const attempts=row.attempts+1;
    await db.prepare('UPDATE enquiry_mail_outbox SET attempts=?,first_attempt=COALESCE(first_attempt,?),next_attempt=? WHERE enquiry_id=? AND lease_owner=?').run(attempts,time,time+Math.min(3600000,60000*2**Math.min(attempts-1,6)),row.enquiry_id,worker);
    try{
     const record=await db.prepare('SELECT payload FROM enquiries WHERE id=?').get(row.enquiry_id);
     const data=JSON.parse(unseal(record.payload,key));
     const response=await fetchImpl('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${mail.apiKey}`,'Content-Type':'application/json','Idempotency-Key':`vertex-enquiry/${row.enquiry_id}`},body:JSON.stringify(enquiryMessage(row.enquiry_id,data,mail.from)),signal:AbortSignal.timeout(8000)});
     if(closed)break;
     const result=await response.json().catch(()=>({}));
     if(response.ok&&typeof result.id==='string'&&result.id.length<=200){await db.prepare("UPDATE enquiry_mail_outbox SET status='accepted',provider_id=?,last_code=NULL,lease_until=0,lease_owner=NULL WHERE enquiry_id=? AND lease_owner=?").run(result.id,row.enquiry_id,worker);await store.log(null,'enquiry_mail_accepted',row.enquiry_id);}
     else{const retry=response.status>=500||[408,409,429].includes(response.status);await db.prepare('UPDATE enquiry_mail_outbox SET status=?,last_code=?,lease_until=0,lease_owner=NULL WHERE enquiry_id=? AND lease_owner=?').run(retry?'pending':'review',String(response.status),row.enquiry_id,worker);console.error(`Enquiry email ${row.enquiry_id}: provider HTTP ${response.status}; ${retry?'retry scheduled':'configuration review required'}.`);}
    }catch{if(!closed){await db.prepare("UPDATE enquiry_mail_outbox SET last_code='network_or_payload_error',lease_until=0,lease_owner=NULL WHERE enquiry_id=? AND lease_owner=?").run(row.enquiry_id,worker);console.error(`Enquiry email ${row.enquiry_id}: send attempt failed; retry scheduled.`);}}
   }
  }finally{busy=false;}
 }
 const kick=()=>void drain().catch(()=>console.error('Enquiry email worker failed.'));
 const timer=setInterval(kick,60000);timer.unref();
 return {enqueue,kick,drain,close(){closed=true;clearInterval(timer);}};
}
