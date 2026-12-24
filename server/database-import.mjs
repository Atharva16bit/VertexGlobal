import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {unseal} from './security.mjs';
const tables=['users','state','limits','audit','enquiries','releases','media','media_bytes','enquiry_mail_outbox','customers','customer_enquiries','admin_google'];
// Import a consistent offline snapshot into an empty destination. Never overwrite live data.
export async function importLocalDatabase(store,sourceFile,key){
 const source=new DatabaseSync(path.resolve(sourceFile),{readOnly:true});
 try{
  source.exec('BEGIN');
  const existing=new Set(source.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r=>r.name));
  if(!['users','state','enquiries'].every(t=>existing.has(t)))throw new Error('Source is not a Vertex Global database.');
  if(source.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw new Error('Source integrity check failed.');
  const snapshots=Object.fromEntries(tables.map(t=>[t,existing.has(t)?source.prepare('SELECT * FROM '+t).all():[]]));
  const check=snapshots.state.find(r=>r.key==='encryptionCheck');
  if(check&&unseal(JSON.parse(check.value),key)!=='vertex-data-key-v1')throw new Error('Source DATA_KEY does not match.');
  for(const row of snapshots.enquiries)JSON.parse(unseal(row.payload,key));
  for(const row of snapshots.users)unseal(row.totp_secret,key);
  for(const row of snapshots.customers)JSON.parse(unseal(row.profile,key));
  for(const media of snapshots.media){
   if(!/^[a-f0-9-]{36}\.webp$/.test(media.filename))throw new Error('Invalid source media filename.');
   if(!snapshots.media_bytes.some(b=>b.id===media.id))snapshots.media_bytes.push({id:media.id,bytes:await readFile(path.join(path.dirname(sourceFile),'uploads',media.filename))});
  }
  const count=Object.values(snapshots).reduce((n,rows)=>n+rows.length,0);
  const bytes=snapshots.media_bytes.reduce((n,r)=>n+r.bytes.length,0);
  if(count>20000||bytes>50*1024*1024)throw new Error('Import exceeds this small-site migration limit. Use a provider-assisted import.');
  await store.transaction(async()=>{
   for(const t of ['users','enquiries','releases','media','audit','enquiry_mail_outbox','customers','customer_enquiries','admin_google']){
    if((await store.db.prepare('SELECT COUNT(*) AS n FROM '+t).get()).n)throw new Error('Destination is not empty. Import cancelled.');
   }
   if((await store.db.prepare("SELECT COUNT(*) AS n FROM state WHERE key<>'encryptionCheck'").get()).n)throw new Error('Destination contains content. Import cancelled.');
   for(const table of tables){
    const columns=store.engine==='postgres'?await store.db.prepare("SELECT column_name AS name FROM information_schema.columns WHERE table_schema='vertex_private' AND table_name=?").all(table):await store.db.prepare('PRAGMA table_info('+table+')').all();
    const allowed=new Set(columns.map(r=>r.name));
    for(const row of snapshots[table]){
     if(table==='state'&&row.key==='encryptionCheck')continue;
     const columns=Object.keys(row);if(columns.some(c=>!allowed.has(c)))throw new Error('Unsupported source schema.');
     const values=columns.map(c=>row[c]);
     if(table==='enquiry_mail_outbox'){for(const c of ['lease_until','lease_owner'])if(columns.includes(c))values[columns.indexOf(c)]=c==='lease_until'?0:null;}
     await store.db.prepare(`INSERT INTO ${table}(${columns.join(',')}) VALUES(${columns.map(()=>'?').join(',')})`).run(...values);
    }
   }
   await store.set('databaseImport',{at:Date.now(),rows:count});
   if(store.engine==='postgres')for(const table of ['users','audit'])await store.db.prepare("SELECT setval(pg_get_serial_sequence('vertex_private."+table+"','id'),GREATEST(COALESCE((SELECT MAX(id) FROM "+table+"),0),1),EXISTS(SELECT 1 FROM "+table+"))").get();
   await store.log(null,'database_imported');
  });
  source.exec('COMMIT');return {rows:count,media:snapshots.media.length,enquiries:snapshots.enquiries.length,users:snapshots.users.length};
 }finally{source.close();}
}
