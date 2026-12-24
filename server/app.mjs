import {roles,allows,routePermission} from './roles.mjs';
import {teamAction,acceptInvite} from './team.mjs';
import {createAccounts} from './accounts.mjs';
import {createEnquiryMailer} from './enquiry-mail.mjs';
import http from 'node:http';
import path from 'node:path';
import {readFile,writeFile,mkdir,rm,realpath,stat} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import sharp from 'sharp';
import {openManagedStore} from './managed-store.mjs';
import {handleSetup} from './hosted-setup.mjs';
import {token,hash,safeEqual,verifyPassword,verifyTotp,seal,unseal,signedToken,verifySigned,ipKey} from './security.mjs';
import {seedContent,validateContent,validateEnquiry,exact,text,PAGE_FIELDS,CONTENT_SCHEMA_VERSION,validatePageOverrides} from './content.mjs';
import {projectRoot} from './config.mjs';
import {categories} from '../src/catalog.mjs';
import {migrateChilliesToFruits} from './catalog-migration.mjs';
const adminRoot=path.join(projectRoot,'admin');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8','.xml':'application/xml; charset=utf-8','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.woff':'font/woff'};
export async function createApplication(config){
 const store=await openManagedStore(config),db=store.db;
 const accounts=createAccounts({store,config});
 await db.prepare("INSERT INTO state(key,value) VALUES('draft',?) ON CONFLICT(key) DO NOTHING").run(JSON.stringify(seedContent()));
 await mkdir(path.join(config.dataDir,'uploads'),{recursive:true,mode:0o700});
 await store.hydrateMedia();
 const migrated=migrateChilliesToFruits((await store.get('draft')));
 if(migrated){
  await store.backup(path.join(config.dataDir,'before-catalog-v4.sqlite'));
  const previous=(await store.get('active'));let replacement=null,published=null,actor=null;
  if(previous){const old=(await db.prepare('SELECT snapshot,actor FROM releases WHERE id=?').get(previous));if(!old)throw new Error('Published release metadata missing.');published=migrateChilliesToFruits(JSON.parse(old.snapshot));if(published){actor=old.actor;replacement=randomUUID();await buildRelease(published,replacement);}}
  await store.transaction(async()=>{(await store.set('draft',migrated));if(replacement){(await db.prepare('INSERT INTO releases(id,created,actor,snapshot) VALUES(?,?,?,?)').run(replacement,Date.now(),actor,JSON.stringify(published)));(await store.set('active',replacement));}(await store.log(null,'catalog_migrated','expanded-v4')); });
 }

 // Recompile the active content snapshot once after a code update. Preserve the separate draft.
 const {version:codeVersion}=JSON.parse(await readFile(path.join(projectRoot,'package.json'),'utf8'));
 const active=(await store.get('active'));
 if(active){
  const manifest=await readFile(path.join(config.dataDir,'releases',active,'manifest.json'),'utf8').then(JSON.parse).catch(()=>null);
  if(!manifest){
   const previous=await db.prepare('SELECT snapshot FROM releases WHERE id=?').get(active);
   if(!previous)throw new Error('Published release metadata missing.');
   await buildRelease(validateContent(JSON.parse(previous.snapshot),(await db.prepare('SELECT filename FROM media').all()).map(m=>'/assets/uploads/'+m.filename)),active);
  }else if(manifest.codeVersion!==codeVersion||manifest.contentSchemaVersion!==CONTENT_SCHEMA_VERSION){
   const old=(await db.prepare('SELECT snapshot,actor FROM releases WHERE id=?').get(active));if(!old)throw new Error('Published release metadata missing.');
   const original=JSON.parse(old.snapshot),snapshot=migrateChilliesToFruits(original)||original;
   const media=(await db.prepare('SELECT filename FROM media').all()).map(m=>'/assets/uploads/'+m.filename);
   const checked=validateContent(snapshot,media),id=randomUUID();await buildRelease(checked,id);
   await store.transaction(async()=>{(await db.prepare('INSERT INTO releases(id,created,actor,snapshot) VALUES(?,?,?,?)').run(id,Date.now(),old.actor,JSON.stringify(checked)));(await store.set('active',id));(await store.log(null,'code_update',codeVersion)); });
  }
 }
 const mailer=await createEnquiryMailer({store,key:config.key,mail:config.mail});
 mailer.kick();
 let publishing=false,hashing=false,uploading=false,backingUp=false,lastPrune=0;
 async function root(){const id=(await store.get('active'));return id?path.join(config.dataDir,'releases',id,'site'):path.join(projectRoot,'dist');}
 function cookie(res,name,value,age=28800){res.appendHeader('Set-Cookie',`${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${config.production?'; Secure':''}`);}
 const mediaPaths=async()=>(await db.prepare('SELECT filename FROM media').all()).map(m=>'/assets/uploads/'+m.filename);
 async function session(req){const raw=req.cookies[config.cookieName];if(!raw||raw.length>100)return null;const row=(await db.prepare('SELECT s.*,u.email,u.role,u.active FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=?').get(hash(raw)));const now=Date.now();if(!row||!row.active||!roles.includes(row.role)||row.expires<now||row.seen<now-1800000)return null;(await db.prepare('UPDATE sessions SET seen=? WHERE hash=?').run(now,row.hash));return row;}
 async function authorize(req,res,owner=false){const s=await session(req);if(!s){json(res,401,{error:'Sign in required.'});return null;}if(owner&&s.role!=='owner'){json(res,403,{error:'Owner permission required.'});return null;}if(!['GET','HEAD'].includes(req.method)&&!safeEqual(req.headers['x-csrf-token']||'',s.csrf)){json(res,403,{error:'Refresh the page and try again.'});return null;}return s;}
 function json(res,status,value){res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(value));}
 async function body(req,max=32000){if(Number(req.headers['content-length'])>max)throw Object.assign(new Error('Request too large.'),{status:413});let size=0;const parts=[];for await(const chunk of req){size+=chunk.length;if(size>max)throw Object.assign(new Error('Request too large.'),{status:413});parts.push(chunk);}return Buffer.concat(parts);}
 async function input(req,max){if(!String(req.headers['content-type']).startsWith('application/json'))throw Object.assign(new Error('JSON content required.'),{status:415});try{return JSON.parse((await body(req,max)).toString('utf8'));}catch(error){if(error.status)throw error;throw Object.assign(new Error('Invalid JSON.'),{status:400});}}
 async function limit(req,res,key,count,period){if((await store.limit(key+':'+ipKey(req.ip,config.key),count,period)))return true;res.setHeader('Retry-After',String(Math.ceil(period/1000)));json(res,429,{error:'Too many attempts. Please try again later.'});return false;}
 async function buildRelease(content,id){
 const dir=path.join(config.dataDir,'releases',id);await mkdir(dir,{recursive:true,mode:0o700});const source=path.join(dir,'content.json');await writeFile(source,JSON.stringify(content),{mode:0o600});
 await new Promise((resolve,reject)=>{const child=spawn(process.execPath,['scripts/build.mjs'],{cwd:projectRoot,env:{...process.env,SITE_ORIGIN:config.siteOrigin,PUBLIC_SITE:String(config.publicSite),BUILD_OUT:path.join(dir,'site'),CONTENT_FILE:source,MEDIA_DIR:path.join(config.dataDir,'uploads'),BUILD_MANIFEST:path.join(dir,'manifest.json')},stdio:['ignore','ignore','pipe']});let output='';child.stderr.on('data',data=>{output=(output+data).slice(-1000)});const timeout=setTimeout(()=>child.kill(),60000);child.on('error',reject);child.on('close',code=>{clearTimeout(timeout);code===0?resolve():reject(new Error('Publication build failed.'))});});
 await rm(source);return dir;
 }
 async function serve(req,res,file,status=200){const ext=path.extname(file);if(!types[ext]){res.statusCode=404;res.end('Not found');return;}res.statusCode=status;res.setHeader('Content-Type',types[ext]);res.end(req.method==='HEAD'?undefined:await readFile(file));}
 const server=http.createServer(async(req,res)=>{
 const requestId=randomUUID();res.setHeader('X-Request-ID',requestId);
 res.once('finish',()=>{if(res.statusCode>=500)console.error(JSON.stringify({event:'http_server_error',requestId,status:res.statusCode,method:['GET','HEAD','PUT','POST'].includes(req.method)?req.method:'OTHER'}));});
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 if(config.production)res.setHeader('Strict-Transport-Security','max-age=31536000');
 try{
 const expected=new URL(config.origin);const host=req.headers.host;
 if(config.production&&host==='www.'+expected.host&&['GET','HEAD'].includes(req.method)){res.writeHead(308,{Location:config.origin+req.url});res.end();return;}
 if(host!==expected.host){json(res,400,{error:'Invalid host.'});return;}
 const peer = req.socket.remoteAddress || '';
const trusted = config.trustedProxies.includes(peer);

// Render's public ingress terminates TLS before forwarding to Node.
// Restrict this deployment-specific exception to its assigned hostname.
const renderIngress =
  process.env.RENDER === 'true' &&
  typeof process.env.RENDER_EXTERNAL_HOSTNAME === 'string' &&
  /^[a-z0-9-]+\.onrender\.com$/.test(
    process.env.RENDER_EXTERNAL_HOSTNAME
  ) &&
  (expected.hostname === process.env.RENDER_EXTERNAL_HOSTNAME ||
   expected.hostname === 'vertexglobals.in');

const forwardedHttps =
  req.headers['x-forwarded-proto'] === 'https';
// Render's direct HTTP health probe need not pass through the HTTPS ingress.
// The sole exception is an exact, read-only, non-sensitive readiness endpoint.
const renderReadinessProbe = renderIngress && req.method === 'GET' && req.url === '/api/health';

if (
  config.production &&
  !req.socket.encrypted &&
  !((trusted || renderIngress) && forwardedHttps) && !renderReadinessProbe
) {
  json(res, 426, { error: 'HTTPS required.' });
  return;
}
 req.ip=trusted?String(req.headers['x-forwarded-for']||peer).split(',').at(-1).trim():peer;
 req.cookies=Object.fromEntries(String(req.headers.cookie||'').split(';').map(p=>p.trim().split('=')).filter(p=>p.length===2));
 const url=new URL(req.url,config.origin),route=url.pathname;
 if(!['GET','HEAD','POST','PUT'].includes(req.method)){res.setHeader('Allow','GET, HEAD, POST, PUT');json(res,405,{error:'Method not allowed.'});return;}
 if(!['GET','HEAD'].includes(req.method)&&req.headers.origin!==config.origin){json(res,403,{error:'Request origin rejected.'});return;}
 if(route==='/api/health'&&req.method==='GET'){try{await db.prepare('SELECT 1 AS ready').get();json(res,200,{status:'ok'});}catch{json(res,503,{status:'unavailable'});}return;}
 if(route.startsWith('/api/')&&Date.now()-lastPrune>60000){await store.prune();lastPrune=Date.now();}
 if(await handleSetup({req,res,route,store,config,input,json,cookie,limit}))return;
 if(await acceptInvite({req,res,route,store,config,input,json,cookie,limit}))return;
 if(await accounts.handle({req,res,route,url,input,json,limit,authorize,cookie}))return;
 if(route==='/api/login'&&req.method==='POST'){
 if(!(await limit(req,res,'login',10,900000)))return;
 const data=await input(req,2000);exact(data,['email','password','code']);
 if(typeof data.email!=='string'||data.email.length>150||typeof data.password!=='string'||data.password.length>128||typeof data.code!=='string'){json(res,401,{error:'Invalid sign-in details.'});return;}
 const email=data.email.trim().toLowerCase();if(!(await store.limit('account:'+ipKey(email,config.key),10,900000))){json(res,429,{error:'Too many attempts. Please try again later.'});return;}
 if(hashing){json(res,429,{error:'Please wait and try again.'});return;}hashing=true;
 let user,valid=false;try{user=(await db.prepare('SELECT * FROM users WHERE email=? AND active=1').get(email));const fake=(await store.get('dummyHash'));if(user||fake)valid=await verifyPassword(data.password,user?.password_hash||fake);}finally{hashing=false;}
 const counter=user&&valid?verifyTotp(unseal(user.totp_secret,config.key),data.code,user.last_counter):null;
 if(!user||!valid||counter===null){(await store.log(null,'login_failed'));json(res,401,{error:'Invalid sign-in details.'});return;}
 const changed=(await db.prepare('UPDATE users SET last_counter=? WHERE id=? AND active=1 AND last_counter<?').run(counter,user.id,counter));if(!changed.changes){json(res,401,{error:'Invalid sign-in details.'});return;}
 const raw=token(),csrf=token(),now=Date.now();(await db.prepare('INSERT INTO sessions(hash,user_id,csrf,created,seen,expires) VALUES(?,?,?,?,?,?)').run(hash(raw),user.id,csrf,now,now,now+8*3600000));cookie(res,config.cookieName,raw);(await store.log(user.id,'login'));json(res,200,{user:{email:user.email,role:user.role},csrf});return;
 }
 if(route==='/api/session'&&req.method==='GET'){const s=await authorize(req,res);if(s)json(res,200,{user:{email:s.email,role:s.role},csrf:s.csrf});return;}
 if(route==='/api/logout'&&req.method==='POST'){const s=await authorize(req,res);if(!s)return;(await db.prepare('DELETE FROM sessions WHERE hash=?').run(s.hash));cookie(res,config.cookieName,'',0);(await store.log(s.user_id,'logout'));json(res,200,{ok:true});return;}
 if(route==='/api/enquiries/token'&&req.method==='GET'){if(!(await limit(req,res,'form-token',30,60000)))return;const value=signedToken(config.key);cookie(res,'vg_form',value,3600);json(res,200,{token:value});return;}
 if(route==='/api/enquiries'&&req.method==='POST'){
 if(config.production&&!config.mail?.enabled){json(res,503,{error:'Online submission is temporarily unavailable. Please email sales@vertexglobals.in or contact us through WhatsApp.'});return;}
 if(!(await limit(req,res,'enquiry',5,900000)))return;
 const raw=req.headers['x-csrf-token'];if(!safeEqual(raw||'',req.cookies.vg_form||'')||!verifySigned(raw,config.key,1000)){json(res,403,{error:'Please refresh the form and try again.'});return;}
 const data=validateEnquiry(await input(req,16000));const old=(await db.prepare('SELECT id FROM enquiries WHERE idempotency=?').get(hash(data.idempotency)));
 if(old){json(res,409,{error:'This enquiry has already been received. Please check your earlier confirmation.'});return;}
 const id='VG-'+randomUUID().replaceAll('-','').slice(0,16).toUpperCase(),receipt=token();
 const buyer=await accounts.customer(req);
 const created=await store.transaction(async()=>{
  if(await db.prepare('SELECT id FROM enquiries WHERE idempotency=?').get(hash(data.idempotency)))return false;
  await db.prepare('INSERT INTO enquiries(id,payload,created,idempotency,receipt_hash,receipt_expires) VALUES(?,?,?,?,?,?)').run(id,seal(JSON.stringify(data),config.key),Date.now(),hash(data.idempotency),hash(receipt),Date.now()+900000);
  if(buyer)await db.prepare('INSERT INTO customer_enquiries(enquiry_id,customer_id) SELECT ?,id FROM customers WHERE id=? AND active=1').run(id,buyer.customer_id);
  await mailer.enqueue(id);await store.log(null,'enquiry_received',id);return true;
 });
 if(!created){json(res,409,{error:'This enquiry has already been received. Please check your earlier confirmation.'});return;}
 cookie(res,'vg_receipt',receipt,900);json(res,201,{reference:id,redirect:'/thank-you/',emailStatus:'queued'});mailer.kick();return;
 }
 if(route==='/api/enquiries/receipt'&&req.method==='GET'){const raw=req.cookies.vg_receipt||'';const found=raw.length<=100?(await db.prepare('SELECT id FROM enquiries WHERE receipt_hash=? AND receipt_expires>?').get(hash(raw),Date.now())):null;json(res,found?200:404,found?{reference:found.id}:{error:'No recent submission found in this browser.'});return;}
 if(route.startsWith('/api/admin/')){
 const s=await authorize(req,res);if(!s)return;
 if(!allows(s.role,routePermission(route))){json(res,403,{error:'Permission required.'});return;}
 if(!(await limit(req,res,'admin',120,60000)))return;

 if(route==='/api/admin/customers'&&req.method==='GET'){
  const rows=await db.prepare('SELECT c.id,c.profile,c.active,c.created,(SELECT COUNT(*) FROM customer_enquiries e WHERE e.customer_id=c.id) AS count FROM customers c ORDER BY c.created DESC LIMIT 101').all();
  json(res,200,{customers:rows.slice(0,100).map(r=>{const {email,name,company,country}=accounts.read(r);return {id:r.id,email,name,company,country,active:Boolean(r.active),created:r.created,enquiries:Number(r.count)};}),hasMore:rows.length>100});return;
 }
 const customerMatch=route.match(/^\/api\/admin\/customers\/([a-f0-9-]{36})$/);
 if(customerMatch&&req.method==='PUT'){
  const data=await input(req,1000);exact(data,['active']);if(typeof data.active!=='boolean'){json(res,400,{error:'Invalid status.'});return;}
  const changed=await store.transaction(async()=>{const result=await db.prepare('UPDATE customers SET active=? WHERE id=?').run(data.active?1:0,customerMatch[1]);if(!result.changes)return false;if(!data.active)await db.prepare('DELETE FROM customer_sessions WHERE customer_id=?').run(customerMatch[1]);await store.log(s.user_id,'customer_access_changed',customerMatch[1]);return true;});
  json(res,changed?200:404,changed?{ok:true}:{error:'Account not found.'});return;
 }
 // Aggregate information without transferring buyer records or secrets.
 if(route==='/api/admin/overview'&&req.method==='GET'){
  const draft=await store.get('draft');
  const activeRelease=await store.get('active');
  const {n:mediaCount}=await db.prepare('SELECT COUNT(*) AS n FROM media').get();
  const overview={draftRevision:draft.revision,productCategories:draft.products.length,
   mediaCount:Number(mediaCount),activeRelease,public:config.publicSite,publishing,categories:categories.map(({id,name})=>({id,name}))};
  if(allows(s.role,'enquiries')){
   const rows=await db.prepare('SELECT status,COUNT(*) AS n FROM enquiries GROUP BY status').all();
   const counts={total:0,new:0,contacted:0,closed:0};
   for(const row of rows){
    counts.total+=Number(row.n);
    if(['new','contacted','closed'].includes(row.status))counts[row.status]=Number(row.n);
   }
   const recent=await db.prepare('SELECT COUNT(*) AS n FROM enquiries WHERE created>=?').get(Date.now()-30*86400000);
   overview.enquiries={...counts,last30Days:Number(recent.n)};
  }
  json(res,200,overview);return;
 }

 if(await teamAction({route,req,res,s,store,config,input,json,limit}))return;
 // Revoke editor sessions only. Owner account creation and recovery remain
 // privileged operator actions, not browser operations.
 const revokeMatch=route.match(/^\/api\/admin\/team\/([1-9][0-9]{0,14})\/revoke-sessions$/);
 if(revokeMatch&&req.method==='POST'){
  exact(await input(req,1000),[]);
  const id=Number(revokeMatch[1]);
  const result=await store.transaction(async()=>{
   const account=await db.prepare('SELECT id,role FROM users WHERE id=?').get(id);
   if(!account)return 'missing';
   if(account.role==='owner'||account.id===s.user_id)return 'forbidden';
   await db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
   await store.log(s.user_id,'editor_sessions_revoked',id);
   return 'ok';
  });
  if(result==='missing'){json(res,404,{error:'Account not found.'});return;}
  if(result==='forbidden'){json(res,403,{error:'Only employee sessions can be revoked here.'});return;}
  json(res,200,{ok:true});return;
 }

 // These are configuration indicators, not external provider health checks.
 if(route==='/api/admin/integrations'&&req.method==='GET'){
  const rows=await db.prepare('SELECT status,COUNT(*) AS n FROM enquiry_mail_outbox GROUP BY status').all();
  const notifications={pending:0,accepted:0,review:0};
  for(const row of rows)if(['pending','accepted','review'].includes(row.status))notifications[row.status]=Number(row.n);
  json(res,200,{database:{engine:store.engine,remote:Boolean(store.remote)},email:{configured:Boolean(config.mail?.enabled),notifications},website:{public:config.publicSite},google:{configured:accounts.enabled},backup:{lastCreatedAt:await store.get('lastBackup')}});return;
 }

 // Authenticated media inventory (the bytes remain behind the existing
 // authenticated preview route). Existing upload quotas are unchanged.
 if(route==='/api/admin/media'&&req.method==='GET'){
  const rows=await db.prepare('SELECT m.id,m.filename,m.created,LENGTH(b.bytes) AS size FROM media m LEFT JOIN media_bytes b ON b.id=m.id ORDER BY m.created DESC,m.id LIMIT 101').all();
  json(res,200,{media:rows.slice(0,100).map(m=>({id:m.id,path:'/assets/uploads/'+m.filename,preview:'/api/admin/media/'+m.id,created:m.created,sizeBytes:m.size===null?null:Number(m.size)})),hasMore:rows.length>100});return;
 }
 if(route==='/api/admin/content'&&req.method==='GET'){json(res,200,{content:(await store.get('draft')),pageFields:PAGE_FIELDS,categories:categories.map(({id,name})=>({id,name})),active:(await store.get('active')),media:(await mediaPaths()),publishing,public:config.publicSite});return;}
 if(route==='/api/admin/content'&&req.method==='PUT'){
 if(publishing){json(res,409,{error:'Publication in progress. Try again shortly.'});return;}
 const raw=await input(req,128000);
 const content=validateContent(raw,(await mediaPaths()));
 const saved=await store.transaction(async()=>{
  const current=await store.get('draft');
  if(publishing||content.revision!==current.revision)return false;
  // A legacy client without the new pages property must not erase page edits.
  if(!Object.hasOwn(raw,'pages'))content.pages=validatePageOverrides(current.pages??{});
  content.revision++;await store.set('draft',content);await store.log(s.user_id,'draft_saved',content.revision);return true;
 });
 if(!saved){json(res,409,{error:'Another change was saved. Reload before editing.'});return;}
 json(res,200,{content});return;
 }
 if(route==='/api/admin/media'&&req.method==='POST'){
 if(!(await limit(req,res,'upload',10,60000)))return;if(uploading){json(res,429,{error:'An image is being processed. Try again shortly.'});return;}
 const declared=String(req.headers['content-type']||'');if(!['image/jpeg','image/png','image/webp'].includes(declared)){json(res,415,{error:'Use JPEG, PNG or WebP images.'});return;}
 uploading=true;try{const raw=await body(req,5*1024*1024);const processor=sharp(raw,{limitInputPixels:16000000,animated:false,failOn:'error'});const meta=await processor.metadata().catch(()=>{throw Object.assign(new Error('Invalid image. Use a JPEG, PNG or WebP photograph.'),{status:400});});if(!['jpeg','png','webp'].includes(meta.format)||meta.width<200||meta.height<200||(meta.pages||1)>1)throw new Error('Use a still image at least 200px wide and high.');const safe=await processor.rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).webp({quality:82}).toBuffer().catch(()=>{throw Object.assign(new Error('Invalid image data.'),{status:400});});const id=randomUUID(),filename=id+'.webp';await store.saveMedia({id,filename,created:Date.now(),actor:s.user_id,bytes:safe});(await store.log(s.user_id,'image_uploaded',id));json(res,201,{path:'/assets/uploads/'+filename,preview:'/api/admin/media/'+id});}finally{uploading=false;}return;
 }
 const mediaMatch=route.match(/^\/api\/admin\/media\/([a-f0-9-]{36})$/);if(mediaMatch&&req.method==='GET'){const file=(await db.prepare('SELECT filename FROM media WHERE id=?').get(mediaMatch[1]));if(!file){json(res,404,{error:'Image not found.'});return;}await serve(req,res,path.join(config.dataDir,'uploads',file.filename));return;}
 if(route==='/api/admin/publish'&&req.method==='POST'){
  if(publishing){json(res,409,{error:'Already publishing.'});return;}
  publishing=true;let id;
  try{
   const publishInput=await input(req,1000);exact(publishInput,['revision']);
   const snapshot=validateContent(await store.get('draft'),await mediaPaths());
   const previousActive=await store.get('active');
   if(publishInput.revision!==snapshot.revision){json(res,409,{error:'Reload the latest draft before publishing.'});return;}
   if(!await limit(req,res,'publish',4,60000))return;
   id=randomUUID();await buildRelease(snapshot,id);
   await store.transaction(async()=>{
    // Verify the revision and release again after the build. The persistent
    // transaction serializes mutations even when more than one worker exists.
    const actor=await db.prepare('SELECT role,active FROM users WHERE id=?').get(s.user_id);if(!actor?.active||!allows(actor.role,'publish'))throw Object.assign(new Error('Permission changed.'),{status:403});
    const latest=await store.get('draft');
    if(latest.revision!==snapshot.revision||(await store.get('active'))!==previousActive)throw Object.assign(new Error('The draft or active release changed. Reload before publishing.'),{status:409});
    await db.prepare('INSERT INTO releases(id,created,actor,snapshot) VALUES(?,?,?,?)').run(id,Date.now(),s.user_id,JSON.stringify(snapshot));
    await store.set('active',id);await store.log(s.user_id,'published',id);
   });
   json(res,200,{release:id,public:config.publicSite});
  }catch(error){if(id)await rm(path.join(config.dataDir,'releases',id),{recursive:true,force:true});if(error.status||/Invalid|Unexpected/.test(error.message))throw error;json(res,500,{error:'Publication failed. The previous version is still active.'});}
  finally{publishing=false;}return;
 }
 if(route==='/api/admin/releases'&&req.method==='GET'){json(res,200,{active:(await store.get('active')),releases:(await db.prepare('SELECT id,created,actor FROM releases ORDER BY created DESC LIMIT 30').all())});return;}
 if(route==='/api/admin/rollback'&&req.method==='POST'){
  if(publishing){json(res,409,{error:'Publication in progress.'});return;}
  publishing=true;let rebuilt=null;
  try{
   const data=await input(req,1000);exact(data,['id']);
   const priorRevision=(await store.get('draft')).revision,priorActive=await store.get('active');
   const release=typeof data.id==='string'?await db.prepare('SELECT * FROM releases WHERE id=?').get(data.id):null;
   if(!release){json(res,404,{error:'Release not found.'});return;}
   if(migrateChilliesToFruits(JSON.parse(release.snapshot))){json(res,409,{error:'This older version uses a previous catalogue schema. Publish the current draft instead.'});return;}
   const manifest=await readFile(path.join(config.dataDir,'releases',release.id,'manifest.json'),'utf8').then(JSON.parse).catch(()=>null);
   const draft=validateContent(JSON.parse(release.snapshot),await mediaPaths());
   if(manifest?.codeVersion!==codeVersion||manifest?.contentSchemaVersion!==CONTENT_SCHEMA_VERSION){rebuilt=randomUUID();await buildRelease(draft,rebuilt);}
   const target=rebuilt||release.id;
   // Historical cache files may have disappeared when Render restarted.
   if(!rebuilt)await stat(path.join(config.dataDir,'releases',target,'site/index.html')).catch(()=>buildRelease(draft,target));
   const snapshot=JSON.stringify(draft);
   await store.transaction(async()=>{
    const actor=await db.prepare('SELECT role,active FROM users WHERE id=?').get(s.user_id);if(!actor?.active||!allows(actor.role,'publish'))throw Object.assign(new Error('Permission changed.'),{status:403});
    if((await store.get('draft')).revision!==priorRevision||(await store.get('active'))!==priorActive)throw Object.assign(new Error('The draft or active release changed. Reload before restoring.'),{status:409});
    draft.revision=priorRevision+1;
    if(rebuilt)await db.prepare('INSERT INTO releases(id,created,actor,snapshot) VALUES(?,?,?,?)').run(target,Date.now(),s.user_id,snapshot);
    await store.set('active',target);await store.set('draft',draft);await store.log(s.user_id,'rollback',release.id);
   });json(res,200,{ok:true});
  }catch(error){if(rebuilt)await rm(path.join(config.dataDir,'releases',rebuilt),{recursive:true,force:true});throw error;}
  finally{publishing=false;}return;
 }
 if(route==='/api/admin/enquiries'&&req.method==='GET'){json(res,200,{enquiries:(await db.prepare('SELECT e.id,e.status,e.created,o.status AS email_status FROM enquiries e LEFT JOIN enquiry_mail_outbox o ON o.enquiry_id=e.id ORDER BY e.created DESC LIMIT 100').all())});return;}
 const enquiry=route.match(/^\/api\/admin\/enquiries\/(VG-[A-F0-9]{16})$/);
 if(enquiry&&['GET','PUT'].includes(req.method)){
  const row=await db.prepare('SELECT id,status,created,payload FROM enquiries WHERE id=?').get(enquiry[1]);
  if(!row){json(res,404,{error:'Enquiry not found.'});return;}
  if(req.method==='GET'){
   const payload=JSON.parse(unseal(row.payload,config.key));
   // Only buyer-facing fields are returned. Never expose idempotency or
   // receipt metadata, encrypted payloads, or internal notification IDs.
   const details={};
   for(const field of ['name','company','email','country','destination','timeline','message'])details[field]=payload[field]??'';
   details.items=Array.isArray(payload.items)?payload.items.map(({id,quantity,unit,specification,packaging})=>({id,quantity,unit,specification,packaging})):[];
   json(res,200,{id:row.id,status:row.status,created:row.created,details});return;
  }
  const data=await input(req,1000);exact(data,['status']);
  if(!['new','contacted','closed'].includes(data.status))throw new Error('Invalid status');
  await store.transaction(async()=>{
   await db.prepare('UPDATE enquiries SET status=? WHERE id=?').run(data.status,row.id);
   await store.log(s.user_id,'enquiry_status',row.id);
  });
  json(res,200,{ok:true});return;
 }
 if(route==='/api/admin/audit'&&req.method==='GET'){json(res,200,{events:(await db.prepare('SELECT id,at,actor,event,entity FROM audit ORDER BY id DESC LIMIT 100').all())});return;}
 const backupMatch=route.match(/^\/api\/admin\/backups\/(vertex-[0-9TZ-]+(?:-[a-f0-9-]{36})?\.vgbackup)$/);
 if(backupMatch&&req.method==='GET'){
  const file=path.join(config.dataDir,'backups',backupMatch[1]);
  const bytes=await readFile(file).catch(()=>null);
  if(!bytes){json(res,404,{error:'Backup not found. Create a new backup.'});return;}
  res.setHeader('Content-Type','application/octet-stream');res.setHeader('Content-Disposition','attachment; filename="'+backupMatch[1]+'"');res.end(bytes);return;
 }
 if(route==='/api/admin/backup'&&req.method==='POST'){
  if(backingUp){json(res,409,{error:'A backup is already being prepared.'});return;}
  backingUp=true;
  try{
   exact(await input(req,1000),[]);
   if(!await limit(req,res,'backup',4,60000))return;
   const {createBackup}=await import('./backup.mjs');
   const file=await createBackup(store,config);
   await store.log(s.user_id,'backup_created',path.basename(file));
   json(res,201,{file:path.basename(file),download:'/api/admin/backups/'+path.basename(file),message:'Encrypted backup ready to download. Store it separately from DATA_KEY.'});
  }finally{backingUp=false;}
  return;
 }
 json(res,404,{error:'Endpoint not found.'});return;
 }
 if(route.startsWith('/api/')){json(res,404,{error:'Endpoint not found.'});return;}
 if(!['GET','HEAD'].includes(req.method)){json(res,405,{error:'Method not allowed.'});return;}
 if(route==='/account'){res.writeHead(308,{Location:'/account/'});res.end();return;}
 if(route==='/admin'){res.writeHead(308,{Location:'/admin/'});res.end();return;}
 if(route==='/admin/setup/'||route==='/admin/setup'){await serve(req,res,path.join(adminRoot,'setup.html'));return;}
 if(['/admin/setup.js'].includes(route)){await serve(req,res,path.join(adminRoot,'setup.js'));return;}
 if(route==='/admin/invite/'||route==='/admin/invite'){res.setHeader('Referrer-Policy','no-referrer');await serve(req,res,path.join(adminRoot,'invite.html'));return;}
 if(route==='/admin/invite.js'){await serve(req,res,path.join(adminRoot,'invite.js'));return;}
 if(route==='/admin/google-verify/'){await serve(req,res,path.join(adminRoot,'google-verify.html'));return;}
 if(route==='/admin/google-verify.js'){await serve(req,res,path.join(adminRoot,'google-verify.js'));return;}
 if(route==='/admin/'){await serve(req,res,path.join(adminRoot,'index.html'));return;}
 if(['/admin/admin.css','/admin/admin.js'].includes(route)){await serve(req,res,path.join(adminRoot,path.basename(route)));return;}
 const publicRoot=await root();
 let clean;try{clean=decodeURIComponent(route);}catch{json(res,400,{error:'Invalid URL.'});return;}
 if(clean.startsWith('//')||clean.includes('\\')||clean.includes('\0')||clean.split('/').some(p=>p.startsWith('.'))||clean==='/_headers'){json(res,403,{error:'Forbidden.'});return;}
 if(clean.endsWith('/index.html')){res.writeHead(308,{Location:clean.slice(0,-10)+url.search});res.end();return;}
 // Apply the generated per-release CSP, including hashes for structured data.
 const headers=await readFile(path.join(publicRoot,'_headers'),'utf8');let applies=false;
 for(const line of headers.split('\n')){if(line.startsWith('/'))applies=line==='/*'||(line==='/assets/*'&&route.startsWith('/assets/'));else if(applies&&/^\s+[^:]+:/.test(line)){const split=line.indexOf(':');res.setHeader(line.slice(0,split).trim(),line.slice(split+1).trim());}}
 if(config.publicSite&&!['/thank-you/','/404.html','/account/'].includes(route))res.removeHeader('X-Robots-Tag');
 const candidate=path.resolve(publicRoot,'.'+clean);if(!candidate.startsWith(publicRoot+path.sep)&&candidate!==publicRoot){json(res,403,{error:'Forbidden.'});return;}
 try{const info=await stat(candidate);if(info.isDirectory()&&!clean.endsWith('/')){res.writeHead(308,{Location:clean+'/'+url.search});res.end();return;}const file=await realpath(info.isDirectory()?path.join(candidate,'index.html'):candidate);if(!file.startsWith(publicRoot+path.sep))throw new Error('Invalid path');await serve(req,res,file);}catch{await serve(req,res,path.join(publicRoot,'404.html'),404);}
 }catch(error){const status=error.status||((error instanceof SyntaxError||/Invalid|Unexpected|Choose|Select|Use a still|too short|Duplicate/.test(error.message))?400:500);json(res,status,{error:status<500?error.message:'Unable to complete this request.'});}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;server.maxRequestsPerSocket=100;
 server.on('close',()=>{mailer.close();store.close();});
 return {server,store,config};
}
