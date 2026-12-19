import {cleanupFixture} from './test-fixture-cleanup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import os from 'node:os';
import {randomBytes} from 'node:crypto';
import {openManagedStore} from '../server/managed-store.mjs';
import {openStore} from '../server/store.mjs';
import {createEnquiryMailer} from '../server/enquiry-mail.mjs';
import {seal} from '../server/security.mjs';
import {importLocalDatabase} from '../server/database-import.mjs';
import {configuration} from '../server/config.mjs';
const key=randomBytes(32),mail={enabled:true,apiKey:'fixture',from:'website@notify.vertexglobals.in'};
const payload={name:'Buyer',company:'Test Ltd',email:'buyer@example.com',country:'India',items:[{id:'fruits',quantity:'1',unit:'Metric tonnes',specification:'Pomegranate',packaging:''}]};
async function add(store,id='VG-PERSIST'){await store.db.prepare('INSERT INTO enquiries(id,payload,created,idempotency,receipt_hash,receipt_expires) VALUES(?,?,?,?,?,?)').run(id,seal(JSON.stringify(payload),key),Date.now(),id,'receipt',0);}
test('production configuration refuses temporary local database fallback',()=>{assert.throws(()=>configuration({NODE_ENV:'production',DATA_KEY:key.toString('hex')}),/Production requires/)});
test('pending email survives replacement of the entire Render-style local cache',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'vg-outbox-'));let time=Date.now();const config={key,databaseUrl:pathToFileURL(path.join(dir,'external.sqlite')).href,dataDir:path.join(dir,'cache-a')};let store,mailer;
 try{store=await openManagedStore(config);await add(store);mailer=await createEnquiryMailer({store,key,mail,now:()=>time,fetchImpl:async()=>{throw Error('network')}});await mailer.enqueue('VG-PERSIST');await mailer.drain();mailer.close();store.close();store=null;await rm(config.dataDir,{recursive:true,force:true});time+=61000;config.dataDir=path.join(dir,'cache-b');store=await openManagedStore(config);let sent=0;mailer=await createEnquiryMailer({store,key,mail,now:()=>time,fetchImpl:async()=>{sent++;return Response.json({id:'accepted-after-restart'})}});await mailer.drain();assert.equal(sent,1);assert.equal((await store.db.prepare('SELECT status FROM enquiry_mail_outbox').get()).status,'accepted');assert.equal((await store.db.prepare('SELECT COUNT(*) AS n FROM enquiries').get()).n,1);}finally{mailer?.close();store?.close();await cleanupFixture(dir);}
});
test('two independent workers claim only one pending email',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'vg-workers-'));const config={key,databaseUrl:pathToFileURL(path.join(dir,'db.sqlite')).href,dataDir:path.join(dir,'a')};let a,b,ma,mb;let sent=0;
 try{a=await openManagedStore(config);b=await openManagedStore({...config,dataDir:path.join(dir,'b')});await add(a);const fetchImpl=async()=>{sent++;return Response.json({id:'only-once'})};ma=await createEnquiryMailer({store:a,key,mail,fetchImpl});mb=await createEnquiryMailer({store:b,key,mail,fetchImpl});await ma.enqueue('VG-PERSIST');await Promise.all([ma.drain(),mb.drain()]);assert.equal(sent,1);assert.equal((await a.db.prepare('SELECT status FROM enquiry_mail_outbox').get()).status,'accepted');}finally{ma?.close();mb?.close();a?.close();b?.close();await cleanupFixture(dir);}
});
test('offline import preserves encrypted enquiries and queue without replacing existing data',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'vg-import-'));let dest;try{
  const sourceDir=path.join(dir,'source'),native=openStore(sourceDir);await add(native);
  native.db.exec("CREATE TABLE enquiry_mail_outbox(enquiry_id TEXT PRIMARY KEY,status TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,next_attempt INTEGER NOT NULL,first_attempt INTEGER,provider_id TEXT,last_code TEXT)");
  native.db.prepare('INSERT INTO enquiry_mail_outbox(enquiry_id,next_attempt) VALUES(?,?)').run('VG-PERSIST',0);native.set('draft',{revision:7,marker:'kept'});native.close();
  dest=await openManagedStore({dataDir:path.join(dir,'dest'),key});const sourceFile=path.join(sourceDir,'vertex.sqlite');
  await assert.rejects(()=>importLocalDatabase(dest,sourceFile,randomBytes(32)));assert.equal((await dest.db.prepare('SELECT COUNT(*) AS n FROM enquiries').get()).n,0);
  const result=await importLocalDatabase(dest,sourceFile,key);assert.equal(result.enquiries,1);assert.equal((await dest.get('draft')).marker,'kept');assert.equal((await dest.db.prepare('SELECT lease_until FROM enquiry_mail_outbox').get()).lease_until,0);
  await assert.rejects(()=>importLocalDatabase(dest,sourceFile,key),/not empty/);assert.equal((await dest.db.prepare('SELECT COUNT(*) AS n FROM enquiries').get()).n,1);
 }finally{dest?.close();await cleanupFixture(dir);}
});
