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
export function enquiryMessage(id,data,from,templateVersion=1){
 const names=new Map(categories.map(c=>[c.id,c.name]));
 const text=[`Website trade enquiry: ${id}`,'',`Name: ${data.name}`,`Company: ${data.company}`,`Email: ${data.email}`,`Destination country: ${data.country}`,'',...data.items.flatMap(item=>[names.get(item.id)||item.id,`Quantity: ${item.quantity} ${item.unit}`,`Specification: ${item.specification||'To be discussed'}`,`Packaging: ${item.packaging||'To be discussed'}`,'']),`Port or delivery location: ${data.destination||'To be discussed'}`,`Required timeline: ${data.timeline||'To be discussed'}`,`Additional requirements: ${data.message||'None provided'}`,'','This is an enquiry, not an order or payment confirmation. Reply to this email to contact the buyer.'].join('\n');
 const message={from:`Vertex Global Website <${from}>`,to:[SALES_EMAIL],reply_to:data.email,subject:`New trade enquiry | ${id}`,text};
 if(templateVersion===0)return message; // Preserve the original payload for legacy idempotent retries.
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const row=(label,value)=>`<tr><th scope="row" style="text-align:left;padding:10px;color:#43505a;border-bottom:1px solid #e4e7e9">${esc(label)}</th><td style="padding:10px;border-bottom:1px solid #e4e7e9;overflow-wrap:anywhere">${esc(value||'To be discussed')}</td></tr>`;
 const table=rows=>`<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px">${rows.join('')}</table>`;
 message.html=`<!doctype html><html lang="en"><body style="margin:0;background:#f4f3ef;font-family:Arial,sans-serif;color:#172632"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" style="max-width:640px;background:#fff" cellspacing="0" cellpadding="0"><tr><td style="background:#172632;color:white;padding:24px"><strong style="font-size:20px">VERTEX GLOBAL</strong><p style="margin:8px 0 0">IMPORT &amp; EXPORT</p></td></tr><tr><td style="padding:24px"><h1 style="font-size:24px;margin:0 0 10px">New trade enquiry</h1><p style="color:#9e302b;font-weight:bold">${esc(id)}</p><h2 style="font-size:18px">Buyer details</h2>${table([row('Name',data.name),row('Company',data.company),row('Email',data.email),row('Destination country',data.country)])}<h2 style="font-size:18px">Requested products</h2>${data.items.map(item=>`<h3 style="font-size:16px;color:#12665e">${esc(names.get(item.id)||item.id)}</h3>${table([row('Quantity',item.quantity+' '+item.unit),row('Specification',item.specification),row('Packaging',item.packaging)])}`).join('')}<h2 style="font-size:18px">Delivery requirements</h2>${table([row('Port / delivery location',data.destination),row('Timeline',data.timeline),row('Additional requirements',data.message||'None provided')])}<p style="font-size:13px;color:#43505a;line-height:1.5">This is an enquiry, not an order or payment confirmation. Reply to this email to contact the buyer.</p></td></tr></table></td></tr></table></body></html>`;
 return message;
}
// Schema lives in managed-store, so both backups and remote migrations include it.
export async function createEnquiryMailer({store,key,mail,fetchImpl=globalThis.fetch,now=Date.now}){
 const db=store.db,worker=randomUUID();let busy=false,closed=false;
 async function enqueue(id){await db.prepare('INSERT INTO enquiry_mail_outbox(enquiry_id,next_attempt,template_version) VALUES(?,?,1)').run(id,now());}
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
     const response=await fetchImpl('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${mail.apiKey}`,'Content-Type':'application/json','Idempotency-Key':`vertex-enquiry/${row.enquiry_id}`},body:JSON.stringify(enquiryMessage(row.enquiry_id,data,mail.from,Number(row.template_version))),signal:AbortSignal.timeout(8000)});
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
