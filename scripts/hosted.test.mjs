import {cleanupFixture} from './test-fixture-cleanup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {randomBytes,randomUUID} from 'node:crypto';
import sharp from 'sharp';
import http from 'node:http';
import {createApplication} from '../server/app.mjs';
import {configuration} from '../server/config.mjs';
import {hash,token,totp,signedToken,unseal} from '../server/security.mjs';
import {restoreBackup} from '../server/backup.mjs';
import {openStore} from '../server/store.mjs';
import {openManagedStore} from '../server/managed-store.mjs';

const root=await mkdtemp(path.join(os.tmpdir(),'vertex-hosted-'));
const key=randomBytes(32),setupToken=token();
const config={production:false,origin:'',siteOrigin:'https://vertexglobals.in',key,dataDir:path.join(root,'cache-1'),cookieName:'vg_session',trustedProxies:[],publicSite:false,setupTokenHash:hash(setupToken),databaseUrl:process.env.VG_TEST_DATABASE_URL||pathToFileURL(path.join(root,'external-database.sqlite')).href};
let app,origin,challenge,setupCookie,owner,firstRelease,secondRelease,uploaded,lead;
const password='A-test-password-never-for-live-839!';
async function start(){app=await createApplication(config);await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+app.server.address().port;config.origin=origin;}
async function stop(){await new Promise(resolve=>app.server.close(resolve));}
async function call(route,method='GET',data,auth,headers={}){return fetch(origin+route,{method,redirect:'manual',headers:{...(method!=='GET'?{'Content-Type':'application/json',Origin:origin}:{}),...(auth?{Cookie:auth.cookie,'X-CSRF-Token':auth.csrf}:{}),...headers},body:data===undefined?undefined:Buffer.isBuffer(data)?data:JSON.stringify(data)});}
await start();
test.after(async()=>{await stop();await cleanupFixture(root);});

test('configuration validates PostgreSQL URL and bootstrap digest',()=>{
 const env={DATA_KEY:key.toString('hex'),DATABASE_URL:'postgresql://postgres.example:fixture@aws-1-eu-central-1.pooler.supabase.com:5432/postgres'};
 assert.equal(configuration(env).databaseUrl,env.DATABASE_URL);
 for(const url of ['http://attacker.example','file:/tmp/x','libsql://example.turso.io','postgresql://user@host/postgres'])assert.throws(()=>configuration({...env,DATABASE_URL:url}));
 assert.throws(()=>configuration({...env,ADMIN_SETUP_TOKEN_HASH:'not-a-digest'}));
});
test('setup is closed without an operator bootstrap hash',async()=>{const value=config.setupTokenHash;config.setupTokenHash='';assert.equal((await call('/api/setup/status')).status,404);config.setupTokenHash=value;assert.equal((await call('/api/setup/status')).status,200);assert.equal((await (await call('/api/setup/status')).json()).durable,true);});
test('setup rejects cross-origin requests, wrong tokens and injected roles',async()=>{
 assert.equal((await call('/api/setup/begin','POST',{setupToken,email:'owner@example.com'},null,{Origin:'https://evil.example'})).status,403);
 assert.equal((await call('/api/setup/begin','POST',{setupToken:token(),email:'owner@example.com'})).status,403);
 assert.equal((await call('/api/setup/begin','POST',{setupToken,email:'owner@example.com',role:'owner'})).status,400);
});
test('setup challenge has encrypted TOTP, short expiry and protected cookie',async()=>{
 const r=await call('/api/setup/begin','POST',{setupToken,email:'Owner@Example.com'});assert.equal(r.status,200);challenge=await r.json();setupCookie=r.headers.get('set-cookie').split(';')[0];
 assert.match(r.headers.get('set-cookie'),/HttpOnly; SameSite=Strict; Max-Age=600/);
 const row=await app.store.db.prepare('SELECT * FROM setup_challenges').get();assert.notEqual(row.secret,challenge.secret);assert.equal(unseal(row.secret,key),challenge.secret);assert.ok(row.expires<=Date.now()+600000);
 assert.equal((await app.store.db.prepare('SELECT COUNT(*) AS n FROM users').get()).n,0);
});
test('setup confirmation requires the challenge CSRF, valid code and strong password',async()=>{
 const auth={cookie:setupCookie,csrf:challenge.csrf};
 assert.equal((await call('/api/setup/confirm','POST',{password,code:'000000'},{cookie:setupCookie,csrf:'wrong'})).status,403);
 assert.equal((await call('/api/setup/confirm','POST',{password,code:'not-six'},auth)).status,400);
 assert.equal((await call('/api/setup/confirm','POST',{password:'short',code:totp(challenge.secret)},auth)).status,400);
});
test('only one owner can be created and setup permanently closes',async()=>{
 const auth={cookie:setupCookie,csrf:challenge.csrf};
 const code=totp(challenge.secret,Math.floor(Date.now()/30000)-1);
 const results=await Promise.all([call('/api/setup/confirm','POST',{password,code},auth),call('/api/setup/confirm','POST',{password,code},auth)]);
 assert.equal(results.filter(r=>r.status===201).length,1);
 assert.equal((await app.store.db.prepare('SELECT COUNT(*) AS n FROM users').get()).n,1);
 assert.equal((await app.store.db.prepare('SELECT COUNT(*) AS n FROM setup_challenges').get()).n,0);
 assert.equal((await call('/api/setup/begin','POST',{setupToken,email:'other@example.com'})).status,404);
});
test('new owner signs in with password and fresh authenticator code',async()=>{
 const r=await call('/api/login','POST',{email:'owner@example.com',password,code:totp(challenge.secret)});assert.equal(r.status,200);const value=await r.json();owner={cookie:r.headers.get('set-cookie').split(';')[0],csrf:value.csrf};assert.equal(value.user.role,'owner');
 assert.equal((await call('/api/admin/content','GET',undefined,owner)).status,200);
});
test('durable uploads survive independently of cache and enforce size bound',async()=>{
 const bytes=await sharp({create:{width:250,height:250,channels:3,background:'#225588'}}).png().toBuffer();
 const r=await call('/api/admin/media','POST',bytes,owner,{'Content-Type':'image/png'});assert.equal(r.status,201);uploaded=(await r.json()).path;
 const row=await app.store.db.prepare('SELECT bytes FROM media_bytes').get();assert.ok(row.bytes.byteLength>0);
 await assert.rejects(()=>app.store.saveMedia({id:randomUUID(),filename:randomUUID()+'.webp',created:Date.now(),actor:1,bytes:Buffer.alloc(1024*1024+1)}),/exceeds 1MB/);
});
async function saveAndPublish(summary){const r=await call('/api/admin/content','GET',undefined,owner);const draft=(await r.json()).content;draft.products[0].short=summary;draft.products[0].image=uploaded;const saved=await call('/api/admin/content','PUT',draft,owner);assert.equal(saved.status,200);const content=(await saved.json()).content;const result=await call('/api/admin/publish','POST',{revision:content.revision},owner);assert.equal(result.status,200);return (await result.json()).release;}
test('remote-mode publishing and draft compare-and-swap remain separate',async()=>{
 firstRelease=await saveAndPublish('First durable published sourcing summary.');secondRelease=await saveAndPublish('Second durable published sourcing summary.');
 const data=await (await call('/api/admin/content','GET',undefined,owner)).json();const draft=data.content;draft.products[0].short='Unpublished draft must survive without becoming public.';
 const saves=await Promise.all([call('/api/admin/content','PUT',draft,owner),call('/api/admin/content','PUT',draft,owner)]);assert.deepEqual(saves.map(r=>r.status).sort(),[200,409]);
});
test('enquiries persist encrypted in the external database',async()=>{
 const value=signedToken(key,Date.now()-2000);
 const r=await call('/api/enquiries','POST',{name:'Trade Buyer',company:'Test Trading',email:'buyer@example.com',country:'India',destination:'',timeline:'',message:'Fixture enquiry',items:[{id:'fruits',quantity:'1',unit:'Metric tonnes',specification:'Pomegranate',packaging:''}],consent:true,website:'',idempotency:randomUUID()},{cookie:'vg_form='+value,csrf:value});assert.equal(r.status,201);lead=(await r.json()).reference;
 const row=await app.store.db.prepare('SELECT payload FROM enquiries WHERE id=?').get(lead);assert.ok(!row.payload.includes('buyer@example.com'));
});
test('concurrent duplicate submissions create exactly one enquiry and one outbox entry',async()=>{
 const value=signedToken(key,Date.now()-2000),idempotency=randomUUID();
 const data={name:'Trade Buyer',company:'Test Trading',email:'buyer@example.com',country:'India',destination:'',timeline:'',message:'Duplicate fixture',items:[{id:'fruits',quantity:'1',unit:'Metric tonnes',specification:'Pomegranate',packaging:''}],consent:true,website:'',idempotency};
 const responses=await Promise.all([call('/api/enquiries','POST',data,{cookie:'vg_form='+value,csrf:value}),call('/api/enquiries','POST',data,{cookie:'vg_form='+value,csrf:value})]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);const reference=(await responses.find(r=>r.status===201).json()).reference;
 assert.equal((await app.store.db.prepare('SELECT COUNT(*) AS n FROM enquiry_mail_outbox WHERE enquiry_id=?').get(reference)).n,1);
 await app.store.transaction(async()=>{await app.store.db.prepare('DELETE FROM enquiry_mail_outbox WHERE enquiry_id=?').run(reference);await app.store.db.prepare('DELETE FROM enquiries WHERE id=?').run(reference);});
});
test('empty replacement cache restores media, published site, draft and sessions',async()=>{
 await stop();await rm(config.dataDir,{recursive:true,force:true});config.dataDir=path.join(root,'cache-2');await start();
 assert.equal((await call('/api/session','GET',undefined,owner)).status,200);
 const data=await (await call('/api/admin/content','GET',undefined,owner)).json();assert.equal(data.active,secondRelease);assert.match(data.content.products[0].short,/Unpublished draft/);
 const html=await (await call('/products/')).text();assert.match(html,/Second durable published sourcing summary/);assert.ok(!html.includes('Unpublished draft must survive'));
 assert.equal((await call(uploaded)).status,200);
 assert.equal((await call('/api/admin/enquiries/'+lead,'GET',undefined,owner)).status,200);
 assert.equal((await call('/api/setup/status')).status,404);
 assert.equal((await app.store.db.prepare('SELECT COUNT(*) AS n FROM enquiry_mail_outbox').get()).n,1);
});
test('rollback reconstructs historical release files removed with the cache',async()=>{
 const r=await call('/api/admin/rollback','POST',{id:firstRelease},owner);assert.equal(r.status,200);const html=await (await call('/products/')).text();assert.match(html,/First durable published sourcing summary/);
});
test('owner can download encrypted backup; anonymous requests cannot',async()=>{
 const r=await call('/api/admin/backup','POST',{},owner);assert.equal(r.status,201);const backup=await r.json();
 assert.equal((await call(backup.download)).status,401);
 const download=await call(backup.download,'GET',undefined,owner);assert.equal(download.status,200);assert.match(download.headers.get('content-disposition'),/attachment/);const bundle=await download.text();assert.ok(!bundle.includes('buyer@example.com'));
 const restored=path.join(root,'restored');await restoreBackup(path.join(config.dataDir,'backups',backup.file),restored,key);
 const store=openStore(restored);assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM media_bytes').get().n,1);assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM enquiries').get().n,1);assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM enquiry_mail_outbox').get().n,1);store.close();
});
test('Render health probes work directly; all other routes still require HTTPS forwarding',async()=>{
 const oldRender=process.env.RENDER,oldHost=process.env.RENDER_EXTERNAL_HOSTNAME;process.env.RENDER='true';process.env.RENDER_EXTERNAL_HOSTNAME='vertexglobal.onrender.com';
 const saved={production:config.production,origin:config.origin};config.production=true;config.origin='https://vertexglobals.in';
 const request=(headers,route='/api/health')=>new Promise((resolve,reject)=>{const req=http.request(origin+route,{headers},res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});req.on('error',reject);req.end();});
 try{assert.equal(await request({Host:'vertexglobals.in','X-Forwarded-Proto':'https'}),200);assert.equal(await request({Host:'vertexglobals.in'}),200);assert.equal(await request({Host:'vertexglobals.in'},'/'),426);assert.equal(await request({Host:'vertexglobals.in'},'/api/admin/content'),426);assert.equal(await request({Host:'vertexglobals.in'},'/api/health?extra=1'),426);assert.equal(await request({Host:'attacker.example','X-Forwarded-Proto':'https'}),400);}
 finally{Object.assign(config,saved);if(oldRender===undefined)delete process.env.RENDER;else process.env.RENDER=oldRender;if(oldHost===undefined)delete process.env.RENDER_EXTERNAL_HOSTNAME;else process.env.RENDER_EXTERNAL_HOSTNAME=oldHost;}
});

test('wrong encryption key is rejected before serving persistent data',async()=>{
 await assert.rejects(()=>openManagedStore({...config,dataDir:path.join(root,'wrong-key-cache'),key:randomBytes(32)}),/DATA_KEY does not match/);
});

test('readiness exposes no private data and has a request correlation ID',async()=>{
 const response=await call('/api/health');assert.equal(response.status,200);assert.deepEqual(await response.json(),{status:'ok'});assert.match(response.headers.get('x-request-id'),/^[a-f0-9-]{36}$/);assert.equal(response.headers.get('cache-control'),'no-store');
});
test('readiness reports 503 when database is unavailable without exposing error details',async()=>{
 const original=app.store.db.prepare;app.store.db.prepare=sql=>sql==='SELECT 1 AS ready'?{get:async()=>{throw new Error('private connection details')}}:original(sql);
 try{const response=await call('/api/health');assert.equal(response.status,503);assert.deepEqual(await response.json(),{status:'unavailable'});}finally{app.store.db.prepare=original}
});
