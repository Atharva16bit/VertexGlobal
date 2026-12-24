import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {mkdtemp} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createApplication} from '../server/app.mjs';
import {configuration} from '../server/config.mjs';
import {hash,token,newTotpSecret,totp,seal,signedToken} from '../server/security.mjs';
import {cleanupFixture} from './test-fixture-cleanup.mjs';
const authUrl='https://fixture.supabase.co',publishableKey='sb_publishable_fixture',key=randomBytes(32),flows=new Map(),access=new Map();
const supabaseFetch=async (raw,options)=>{
 const url=new URL(raw);assert.equal(url.origin,authUrl);
 const headers=new Headers(options.headers);assert.equal(headers.get('apikey'),publishableKey);
 if(url.pathname.endsWith('/token')){
  assert.equal(url.searchParams.get('grant_type'),'pkce');
  const {auth_code,code_verifier}=JSON.parse(options.body),flow=flows.get(auth_code);
  if(!flow||flow.bad||createHash('sha256').update(code_verifier).digest('base64url')!==flow.challenge)return Response.json({msg:'Invalid code or verifier',code:'bad_code_verifier'},{status:400});
  flows.delete(auth_code);
  const email=flow.email,identity_data={sub:flow.subject,email,email_verified:!flow.unverified,name:'QA',picture:'https://lh3.googleusercontent.com/fixture-photo'};
  const user={id:randomUUID(),aud:'authenticated',role:'authenticated',email,email_confirmed_at:new Date().toISOString(),app_metadata:{provider:'google',providers:['google']},user_metadata:{sub:'forged',email_verified:true,role:'owner'},identities:[{provider:flow.provider||'google',identity_data}]};
  const token=randomUUID();access.set(token,{user,unavailable:flow.unavailable});
  return Response.json({access_token:token,refresh_token:randomUUID(),expires_in:3600,token_type:'bearer',user});
 }
 const bearer=headers.get('authorization')?.split(' ')[1];
 if(url.pathname.endsWith('/user')){const entry=access.get(bearer);return entry&&!entry.unavailable?Response.json(entry.user):Response.json({msg:'Invalid token'},{status:401});}
 if(url.pathname.endsWith('/logout')){assert.equal(url.searchParams.get('scope'),'local');assert.ok(access.delete(bearer));return new Response(null,{status:204});}
 throw Error('Unexpected Supabase endpoint '+url.pathname);
};
const directory=await mkdtemp(path.join(os.tmpdir(),'vertex-account-'));
const databaseUrl=process.env.VG_ACCOUNT_TEST_DATABASE_URL;
if(databaseUrl){
 const url=new URL(databaseUrl);if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw new Error('Use a disposable localhost database.');
 const pg=await import('pg');const c=new pg.default.Client({connectionString:url.href});await c.connect();await c.query('DROP SCHEMA IF EXISTS vertex_private CASCADE');await c.end();
}
const config={databaseUrl,production:false,port:0,siteOrigin:'https://vertexglobals.in',origin:'',dataDir:directory,key,cookieName:'vg_session',trustedProxies:[],publicSite:false,supabaseAuth:{url:authUrl,publishableKey},supabaseFetch};
const app=await createApplication(config);await new Promise(r=>app.server.listen(0,'127.0.0.1',r));config.origin='http://127.0.0.1:'+app.server.address().port;
test.after(async()=>{await new Promise(r=>app.server.close(r));await cleanupFixture(directory);});
const call=(url,method='GET',body,cookie='',csrf='')=>fetch(config.origin+url,{method,redirect:'manual',headers:{Cookie:cookie,'X-CSRF-Token':csrf,...(method==='GET'?{}:{Origin:config.origin,'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
const getCookie=(res,name)=>res.headers.getSetCookie().find(c=>c.startsWith(name+'=')).split(';')[0];
async function begin(mode,sub,email,{bad=false,owner,wrongState=false,wrongVerifier=false,unverified=false,unavailable=false,provider}={}){
 const res=owner?await call('/api/account/google/link','POST',{},owner.cookie,owner.csrf):await call('/api/account/google/start?mode='+mode);
 assert.equal(res.status,owner?200:303);
 const url=new URL(owner?(await res.json()).url:res.headers.get('location')),code=randomUUID();
 assert.equal(url.origin,authUrl);assert.equal(url.pathname,'/auth/v1/authorize');
 assert.equal(url.searchParams.get('provider'),'google');
 assert.equal(url.searchParams.get('redirect_to'),config.origin+'/api/account/google/callback');
 assert.equal(url.searchParams.get('code_challenge_method')?.toLowerCase(),'s256');
 flows.set(code,{challenge:wrongVerifier?'wrong':url.searchParams.get('code_challenge'),subject:sub,email,bad,unverified,unavailable,provider});
 const cookie=getCookie(res,'vg_oauth'),callback='/api/account/google/callback?'+new URLSearchParams({code});
 const result=await call(callback,'GET',undefined,wrongState?'vg_oauth=wrong':cookie);
 if(!wrongState)assert.match((await call(callback,'GET',undefined,cookie)).headers.get('location'),/error=signin/);
 return result;
}
test('Supabase Auth configuration requires hosted project origin and publishable key only',()=>{
 const env={DATA_KEY:'a'.repeat(64)};
 assert.equal(configuration(env).supabaseAuth.url,'');
 assert.deepEqual(configuration({...env,SUPABASE_AUTH_URL:authUrl,SUPABASE_AUTH_PUBLISHABLE_KEY:publishableKey}).supabaseAuth,{url:authUrl,publishableKey});
 for(const bad of [{SUPABASE_AUTH_URL:authUrl},{SUPABASE_AUTH_URL:authUrl,SUPABASE_AUTH_PUBLISHABLE_KEY:'sb_secret_fixture'},{SUPABASE_AUTH_URL:'https://attacker.example',SUPABASE_AUTH_PUBLISHABLE_KEY:publishableKey},{SUPABASE_AUTH_URL:authUrl+'/path',SUPABASE_AUTH_PUBLISHABLE_KEY:publishableKey}])assert.throws(()=>configuration({...env,...bad}),/Supabase/);
});
test('customer Supabase OAuth validates PKCE, verified identity and replay, separates admin rights and isolates enquiry history',async()=>{
 for(const options of [{bad:true},{wrongState:true},{wrongVerifier:true},{unverified:true},{unavailable:true},{provider:'email'}])assert.match((await begin('customer','abc','a@example.com',options)).headers.get('location'),/error=signin/);
 const r=await begin('customer','a','a@example.com');assert.equal(r.headers.get('location'),'/account/');
 const a=getCookie(r,'vg_customer'),session=await (await call('/api/account/session','GET',undefined,a)).json();
 assert.equal(session.profile.email,'a@example.com');assert.equal(access.size,0);
 assert.equal(session.profile.avatar,'https://lh3.googleusercontent.com/fixture-photo');
 assert.deepEqual(await (await call('/api/account/header')).json(),{signedIn:false});
 const header=await (await call('/api/account/header','GET',undefined,a)).json();assert.equal(header.avatar,session.profile.avatar);assert.equal(header.email,'a@example.com');assert.equal(header.signedIn,true);
 assert.equal((await call('/api/admin/customers','GET',undefined,a)).status,401);
 assert.equal((await call('/api/account/profile','PUT',{role:'owner'},a,session.csrf)).status,400);
 assert.equal((await call('/api/account/profile','PUT',{saved:['onions']},a,'wrong')).status,403);
 assert.equal((await call('/api/account/profile','PUT',{saved:['onions']},a,session.csrf)).status,200);
 const form=signedToken(key,Date.now()-2000);
 const enquiry=await call('/api/enquiries','POST',{name:'QA Buyer',company:'QA Trading',email:'a@example.com',country:'India',destination:'',timeline:'',message:'test',items:[{id:'onions',quantity:'1.25',unit:'Metric tonnes',specification:'Red onions',packaging:''}],consent:true,website:'',idempotency:randomUUID()},a+'; vg_form='+form,form);
 assert.equal(enquiry.status,201);const reference=(await enquiry.json()).reference;
 const history=await (await call('/api/account/session','GET',undefined,a)).json();assert.equal(history.enquiries[0].id,reference);assert.deepEqual(history.profile.saved,['onions']);
 const b=getCookie(await begin('customer','b','b@example.com'),'vg_customer');assert.deepEqual((await (await call('/api/account/session','GET',undefined,b)).json()).enquiries,[]);
 const blocked=await begin('admin','a','a@example.com');assert.match(blocked.headers.get('location'),/error=signin/);
});
test('linked Google administrator requires fresh TOTP; owner can revoke customer sessions',async()=>{
 const secret=newTotpSecret(),db=app.store.db;
 await db.prepare('INSERT INTO users(email,password_hash,role,totp_secret) VALUES(?,?,?,?)').run('owner@example.com','unused','owner',seal(secret,key));
 const user=await db.prepare('SELECT id FROM users WHERE email=?').get('owner@example.com'),raw=token(),csrf=token(),now=Date.now();
 await db.prepare('INSERT INTO sessions(hash,user_id,csrf,created,seen,expires) VALUES(?,?,?,?,?,?)').run(hash(raw),user.id,csrf,now,now,now+600000);
 const owner={cookie:'vg_session='+raw,csrf};
 assert.match((await begin('link','other','other@example.com',{owner})).headers.get('location'),/error=signin/);
 assert.match((await begin('link','owner','owner@example.com',{owner})).headers.get('location'),/google=linked/);
 assert.match((await begin('link','different','owner@example.com',{owner})).headers.get('location'),/error=signin/);
 assert.match((await begin('admin','different','owner@example.com')).headers.get('location'),/error=signin/);
 const start=await begin('admin','owner','owner@example.com');assert.match(start.headers.get('location'),/admin\/google-verify/);
 const mfa=getCookie(start,'vg_google_mfa'),challenge=await (await call('/api/account/google/mfa','GET',undefined,mfa)).json();
 assert.equal((await call('/api/admin/customers','GET',undefined,mfa)).status,401);
 const res=await call('/api/account/google/mfa','POST',{code:totp(secret)},mfa,challenge.csrf);assert.equal(res.status,200);
 assert.equal((await call('/api/account/google/mfa','POST',{code:totp(secret)},mfa,challenge.csrf)).status,401);
 const session=getCookie(res,'vg_session'),admin=await (await call('/api/session','GET',undefined,session)).json();
 const customer=getCookie(await begin('customer','b','b@example.com'),'vg_customer');
 const list=await (await call('/api/admin/customers','GET',undefined,session)).json();
 const b=list.customers.find(c=>c.email==='b@example.com');
 assert.equal((await call('/api/admin/customers/'+b.id,'PUT',{active:false},session,admin.csrf)).status,200);
 assert.equal((await call('/api/account/session','GET',undefined,customer)).status,401);
});
