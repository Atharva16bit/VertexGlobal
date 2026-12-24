import {createPostgresClient} from './postgres-client.mjs';
import {createClient} from '@libsql/client';
import {AsyncLocalStorage} from 'node:async_hooks';
import {mkdir,writeFile,chmod,readFile} from 'node:fs/promises';
import {pathToFileURL,fileURLToPath} from 'node:url';
import path from 'node:path';
import {openStore,migrateRoles} from './store.mjs';
import {seal,unseal} from './security.mjs';

const tables=['users','sessions','state','limits','audit','enquiries','releases','media','media_bytes','setup_challenges','enquiry_mail_outbox','customers','customer_enquiries','admin_google'];
const additions=[
 'CREATE TABLE IF NOT EXISTS team_invites(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, role TEXT NOT NULL, hash TEXT UNIQUE NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, creator INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS invite_challenges(hash TEXT PRIMARY KEY, invite_id TEXT NOT NULL, secret TEXT NOT NULL, csrf TEXT NOT NULL, expires INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS customers(id TEXT PRIMARY KEY, subject TEXT UNIQUE NOT NULL, profile TEXT NOT NULL, created INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1)',
 'CREATE TABLE IF NOT EXISTS customer_sessions(hash TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id), csrf TEXT NOT NULL, seen INTEGER NOT NULL, expires INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS customer_enquiries(enquiry_id TEXT PRIMARY KEY REFERENCES enquiries(id), customer_id TEXT NOT NULL REFERENCES customers(id))',
 'CREATE INDEX IF NOT EXISTS customer_enquiries_owner ON customer_enquiries(customer_id)',
 'CREATE TABLE IF NOT EXISTS admin_google(subject TEXT PRIMARY KEY, user_id INTEGER UNIQUE NOT NULL REFERENCES users(id))',
 'CREATE TABLE IF NOT EXISTS oauth_challenges(hash TEXT PRIMARY KEY, payload TEXT NOT NULL, expires INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS google_admin_challenges(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), csrf TEXT NOT NULL, expires INTEGER NOT NULL)',

 `CREATE TABLE IF NOT EXISTS enquiry_mail_outbox(enquiry_id TEXT PRIMARY KEY REFERENCES enquiries(id),status TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,next_attempt INTEGER NOT NULL,first_attempt INTEGER,provider_id TEXT,last_code TEXT,lease_until INTEGER NOT NULL DEFAULT 0,lease_owner TEXT,template_version INTEGER NOT NULL DEFAULT 0)`,
 'CREATE TABLE IF NOT EXISTS media_bytes(id TEXT PRIMARY KEY REFERENCES media(id), bytes BLOB NOT NULL)',
 'CREATE TABLE IF NOT EXISTS setup_challenges(hash TEXT PRIMARY KEY, email TEXT NOT NULL, secret TEXT NOT NULL, csrf TEXT NOT NULL, expires INTEGER NOT NULL)',
 'CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires)',
 'CREATE INDEX IF NOT EXISTS limits_expires ON limits(expires)',
 'CREATE INDEX IF NOT EXISTS enquiries_created ON enquiries(created)',
 'CREATE INDEX IF NOT EXISTS audit_at ON audit(at)',
];

export async function openManagedStore(config){
 await mkdir(config.dataDir,{recursive:true,mode:0o700});
 const remote=Boolean(config.databaseUrl);
 // Keep the existing schema and legacy local CLI/backup compatibility.
 const bootstrap=openStore(config.dataDir);
 const schema=bootstrap.db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name IN ('users','sessions','state','limits','audit','enquiries','releases','media')").all().map(r=>r.sql.replace('CREATE TABLE ','CREATE TABLE IF NOT EXISTS '));
 bootstrap.close();
 const postgres=/^postgres(?:ql)?:/.test(config.databaseUrl||'');
 if(!postgres&&config.databaseUrl?.startsWith('file:')){
  const {DatabaseSync}=await import('node:sqlite');const db=new DatabaseSync(fileURLToPath(config.databaseUrl),{timeout:5000});
  try{migrateRoles(db);}finally{db.close();}
 }
 const client=postgres?createPostgresClient(config):createClient({url:config.databaseUrl||pathToFileURL(path.join(config.dataDir,'vertex.sqlite')).href,authToken:config.databaseToken});
 const context=new AsyncLocalStorage();
 const execute=(sql,args=[]) => (context.getStore()||client).execute({sql,args});
 try{if(postgres)await client.initialize([...schema,...additions,'ALTER TABLE enquiry_mail_outbox ADD COLUMN IF NOT EXISTS template_version INTEGER NOT NULL DEFAULT 0',
  `DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='users'::regclass AND conname='users_role_check' AND pg_get_constraintdef(oid) NOT LIKE '%manager%') THEN ALTER TABLE users DROP CONSTRAINT users_role_check; ALTER TABLE users ADD CONSTRAINT users_role_check CHECK(role IN ('owner','editor','manager','sales','viewer')); END IF; END $$`]);else await client.batch([...schema,...additions],'write');
 if(!postgres){
 const mailColumns=(await client.execute('PRAGMA table_info(enquiry_mail_outbox)')).rows.map(r=>r.name);
 if(!mailColumns.includes('lease_until'))await client.execute('ALTER TABLE enquiry_mail_outbox ADD COLUMN lease_until INTEGER NOT NULL DEFAULT 0');
 if(!mailColumns.includes('lease_owner'))await client.execute('ALTER TABLE enquiry_mail_outbox ADD COLUMN lease_owner TEXT');
 if(!mailColumns.includes('template_version'))await client.execute('ALTER TABLE enquiry_mail_outbox ADD COLUMN template_version INTEGER NOT NULL DEFAULT 0');
 }}catch(error){await client.close();throw error;}
 const db={prepare(sql){return {
  async get(...args){return (await execute(sql,args)).rows[0];},
  async all(...args){return (await execute(sql,args)).rows;},
  async run(...args){const result=await execute(sql,args);return {changes:result.rowsAffected,lastInsertRowid:result.lastInsertRowid};},
 };}};
 const store={db,remote,engine:postgres?'postgres':'sqlite',
  async transaction(fn){
   if(context.getStore())return fn();
   const tx=await client.transaction('write');
   try{const result=await context.run(tx,fn);await tx.commit();return result;}
   catch(error){if(!tx.closed)await tx.rollback();throw error;}finally{tx.close();}
  },
  async get(key){const row=await db.prepare('SELECT value FROM state WHERE key=?').get(key);return row?JSON.parse(row.value):null;},
  async set(key,value){await db.prepare('INSERT INTO state(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(value));},
  async log(actor,event,entity=''){await db.prepare('INSERT INTO audit(at,actor,event,entity) VALUES(?,?,?,?)').run(Date.now(),actor??null,event,String(entity).slice(0,120));},
  async limit(key,max,period){const now=Date.now();const row=await db.prepare('INSERT INTO limits(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires<=? THEN 1 ELSE count+1 END,expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING count').get(key,now+period,now,now);return row.count<=max;},
  async prune(){const now=Date.now();await client.batch([
   {sql:'DELETE FROM sessions WHERE expires<? OR seen<?',args:[now,now-1800000]},
   {sql:'DELETE FROM limits WHERE expires<?',args:[now]},
   {sql:'DELETE FROM setup_challenges WHERE expires<?',args:[now]},
   {sql:'DELETE FROM customer_sessions WHERE expires<? OR seen<?',args:[now,now-1800000]},
   {sql:'DELETE FROM oauth_challenges WHERE expires<?',args:[now]},
   {sql:'DELETE FROM google_admin_challenges WHERE expires<?',args:[now]},
   {sql:'DELETE FROM invite_challenges WHERE expires<?',args:[now]},
   {sql:'DELETE FROM team_invites WHERE expires<?',args:[now]},
  ],'write');},
  async hydrateMedia(){
   const media=await db.prepare('SELECT id,filename FROM media').all();
   for(const entry of media){
    if(!/^[a-f0-9-]{36}\.webp$/.test(entry.filename))throw new Error('Invalid stored media filename.');
    const row=await db.prepare('SELECT bytes FROM media_bytes WHERE id=?').get(entry.id);
    if(!row){if(remote)throw new Error('Remote media has no stored bytes. Import media before starting.');const bytes=await readFile(path.join(config.dataDir,'uploads',entry.filename));await db.prepare('INSERT INTO media_bytes(id,bytes) VALUES(?,?)').run(entry.id,bytes);continue;}
    await writeFile(path.join(config.dataDir,'uploads',entry.filename),Buffer.from(row.bytes),{mode:0o600});
   }
  },
  async saveMedia({id,filename,created,actor,bytes}){
   if(bytes.length>1024*1024)throw Object.assign(new Error('Processed image exceeds 1MB. Choose a simpler or smaller image.'),{status:413});
   await store.transaction(async()=>{
    const {n}=await db.prepare('SELECT COUNT(*) AS n FROM media').get();
    const {size}=await db.prepare('SELECT COALESCE(SUM(LENGTH(bytes)),0) AS size FROM media_bytes').get();
    if(size+bytes.length>25*1024*1024)throw Object.assign(new Error('Catalogue image storage limit reached (25MB). Contact the administrator.'),{status:409});
    if(n>=100)throw Object.assign(new Error('Catalogue image limit reached (100). Contact the administrator before uploading more.'),{status:409});
    await db.prepare('INSERT INTO media(id,filename,created,actor) VALUES(?,?,?,?)').run(id,filename,created,actor);
    await db.prepare('INSERT INTO media_bytes(id,bytes) VALUES(?,?)').run(id,bytes);
   });
   await writeFile(path.join(config.dataDir,'uploads',filename),bytes,{mode:0o600});
  },
  async backup(file){
   // One read batch gives a consistent cross-table snapshot on the database.
   const results=await client.batch(tables.map(t=>'SELECT * FROM '+t),'read');
   const {DatabaseSync}=await import('node:sqlite');const out=new DatabaseSync(file);
   try{out.exec('PRAGMA foreign_keys=OFF; BEGIN IMMEDIATE;');for(const sql of [...schema,...additions])out.exec(sql);
    for(let i=0;i<tables.length;i++)for(const row of results[i].rows){const columns=Object.keys(row);out.prepare(`INSERT INTO ${tables[i]}(${columns.join(',')}) VALUES(${columns.map(()=>'?').join(',')})`).run(...columns.map(c=>row[c] instanceof ArrayBuffer?Buffer.from(row[c]):row[c]));}
    out.exec('COMMIT');
   }finally{out.close();}
   await chmod(file,0o600);
  },
  close(){return client.close();},
 };
 try{
  await db.prepare("INSERT INTO state(key,value) VALUES('encryptionCheck',?) ON CONFLICT(key) DO NOTHING").run(JSON.stringify(seal('vertex-data-key-v1',config.key)));
  if(unseal(await store.get('encryptionCheck'),config.key)!=='vertex-data-key-v1')throw new Error('Invalid encryption key');
 }catch{client.close();throw new Error('DATA_KEY does not match the persistent database. Restore the correct key.');}
 return store;
}
