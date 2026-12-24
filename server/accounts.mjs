import {randomUUID} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {token,hash,safeEqual,seal,unseal,verifyTotp} from './security.mjs';
import {categories} from '../src/catalog.mjs';
const ids=new Set(categories.map(c=>c.id));
const TTL=600000;
const names=['name','company','country'];
export function googleAvatar(value){
 if(typeof value!=='string'||value.length>2048)return '';
 try{const u=new URL(value);return u.origin==='https://lh3.googleusercontent.com'&&!u.username&&!u.password&&!u.hash?u.href:'';}catch{return '';}
}
const fail=message=>Object.assign(new Error(message),{status:400});
const redirect=(res,location)=>{res.writeHead(303,{Location:location,'Referrer-Policy':'no-referrer'});res.end();};
function parseObject(raw){if(!raw||typeof raw!=='object'||Array.isArray(raw))throw fail('Invalid account data.');return raw;}
function field(value,max){if(typeof value!=='string'||value.length>max||/[\x00-\x1f\x7f]/.test(value))throw fail('Invalid account field.');return value.trim();}
function bounded(raw,keys){parseObject(raw);if(Object.keys(raw).some(k=>!keys.includes(k)))throw fail('Unexpected account field.');return raw;}
// Supabase validates the Google provider. Accept identity data from its authenticated
// user endpoint only, never browser claims or user-editable metadata.
function googleIdentity(user){
 const identities=user?.identities;
 if(!Array.isArray(identities)||identities.length!==1||identities[0].provider!=='google')throw fail('Google-only identity required.');
 const identity=identities[0].identity_data;
 if(!identity||identity.email_verified!==true||typeof identity.sub!=='string'||!identity.sub||identity.sub.length>255||typeof identity.email!=='string'||identity.email.length>254||!user.email_confirmed_at||typeof user.email!=='string'||user.email.toLowerCase()!==identity.email.toLowerCase())throw fail('Google identity could not be verified.');
 return {subject:hash(identity.sub),email:identity.email.toLowerCase(),name:typeof identity.name==='string'?identity.name.slice(0,120):'',avatar:googleAvatar(identity.picture||identity.avatar_url)};
}
export function createAccounts({store,config}){
 const db=store.db,supabase=config.supabaseAuth||{},enabled=Boolean(supabase.url&&supabase.publishableKey),transport=config.supabaseFetch||fetch;
 function authClient(storage){
  return createClient(supabase.url,supabase.publishableKey,{auth:{flowType:'pkce',storageKey:'vg-auth',storage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>{storage.set(k,v);},removeItem:k=>{storage.delete(k);}},persistSession:true,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(url,options)=>transport(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000)})}}).auth;
 }
 const sessionCookie=config.production?'__Host-vg_customer':'vg_customer',flowCookie=config.production?'__Host-vg_oauth':'vg_oauth',mfaCookie=config.production?'__Host-vg_google_mfa':'vg_google_mfa';
 const read=(row)=>JSON.parse(unseal(row.profile,config.key));
 function setCookie(res,name,value,age,same='Strict'){res.appendHeader('Set-Cookie',name+'='+value+'; Path=/; HttpOnly; SameSite='+same+'; Max-Age='+age+(config.production?'; Secure':''));}
 async function customer(req){
  const raw=req.cookies[sessionCookie];if(!raw||raw.length>100)return null;
  const row=await db.prepare('SELECT s.*,c.profile,c.active FROM customer_sessions s JOIN customers c ON c.id=s.customer_id WHERE s.hash=?').get(hash(raw));
  const now=Date.now();if(!row||!row.active||row.expires<=now||row.seen<now-1800000)return null;
  await db.prepare('UPDATE customer_sessions SET seen=? WHERE hash=?').run(now,row.hash);return row;
 }
 async function requireCustomer(req,res,json){const s=await customer(req);if(!s){json(res,401,{error:'Sign in required.'});return null;}if(req.method!=='GET'&&!safeEqual(req.headers['x-csrf-token']||'',s.csrf)){json(res,403,{error:'Refresh your account and try again.'});return null;}return s;}
 async function start(req,res,purpose,adminHash){
  const state=token(),storage=new Map(),auth=authClient(storage);
  const {data,error}=await auth.signInWithOAuth({provider:'google',options:{redirectTo:config.origin+'/api/account/google/callback',skipBrowserRedirect:true,scopes:'openid email profile',queryParams:{prompt:'select_account'}}});
  if(error||!data.url||new URL(data.url).origin!==supabase.url||!storage.has('vg-auth-code-verifier'))throw fail('Google sign-in unavailable.');
  await db.prepare('INSERT INTO oauth_challenges(hash,payload,expires) VALUES(?,?,?)').run(hash(state),seal(JSON.stringify({storage:[...storage],purpose,adminHash}),config.key),Date.now()+TTL);
  setCookie(res,flowCookie,state,TTL/1000,'Lax');
  return data.url;
 }
 async function exchange(code,flow){
  if(!Array.isArray(flow.storage))throw fail('Restart sign-in.');
  const storage=new Map(flow.storage),auth=authClient(storage);
  const {data,error}=await auth.exchangeCodeForSession(code);
  if(error||!data.session?.access_token)throw fail('Google sign-in could not be completed.');
  try{
   const result=await auth.getUser(data.session.access_token);
   if(result.error||!result.data.user)throw fail('Google verification unavailable.');
   return googleIdentity(result.data.user);
  }finally{
   // Never expose or persist the Supabase access/refresh tokens in Vertex Global.
   const revoked=await auth.signOut({scope:'local'});storage.clear();
   if(revoked.error)throw fail('Google session cleanup failed.');
  }
 }
 async function handle({req,res,route,url,input,json,limit,authorize,cookie}){
  if(route==='/api/account/config'&&req.method==='GET'){json(res,200,{google:enabled});return true;}
  if(route==='/api/account/google/start'&&req.method==='GET'){
   if(!enabled){redirect(res,'/account/?error=unavailable');return true;}if(!await limit(req,res,'google-start',12,600000))return true;
   const purpose=url.searchParams.get('mode')==='admin'?'admin':'customer';
   redirect(res,await start(req,res,purpose,null));return true;
  }
  if(route==='/api/account/google/link'&&req.method==='POST'){
   const s=await authorize(req,res);if(!s)return true;
   if(!enabled){json(res,503,{error:'Google sign-in not configured.'});return true;}if(!await limit(req,res,'google-link',6,600000))return true;
   json(res,200,{url:await start(req,res,'link',s.hash)});return true;
  }
  if(route==='/api/account/google/callback'&&req.method==='GET'){
   if(!enabled){redirect(res,'/account/?error=unavailable');return true;}
   // Supabase owns provider state; our HttpOnly flow cookie selects the one-time
   // server-side PKCE verifier. A code from any other flow fails the exchange.
   const state=req.cookies[flowCookie]||'',code=url.searchParams.get('code')||'';
   if(state.length>100||!state){redirect(res,'/account/?error=signin');return true;}
   setCookie(res,flowCookie,'',0,'Lax');
   const row=await db.prepare('DELETE FROM oauth_challenges WHERE hash=? AND expires>? RETURNING payload').get(hash(state),Date.now());
   if(!row||!code||code.length>2048){redirect(res,'/account/?error=signin');return true;}
   const flow=JSON.parse(unseal(row.payload,config.key));
   try{
    const identity=await exchange(code,flow),now=Date.now();
    if(flow.purpose==='link'){
     const active=await db.prepare('SELECT s.user_id,u.email,u.active FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires>? AND s.seen>?').get(flow.adminHash,now,now-1800000);
     if(!active?.active||active.email!==identity.email)throw fail('Admin identity mismatch.');
     await store.transaction(async()=>{
      const prior=await db.prepare('SELECT subject,user_id FROM admin_google WHERE subject=? OR user_id=?').all(identity.subject,active.user_id);
      if(prior.some(p=>p.subject!==identity.subject||p.user_id!==active.user_id))throw fail('Google identity already linked.');
      await db.prepare('INSERT INTO admin_google(subject,user_id) VALUES(?,?) ON CONFLICT(subject) DO NOTHING').run(identity.subject,active.user_id);
      await store.log(active.user_id,'google_admin_linked');
     });
     redirect(res,'/admin/?google=linked');return true;
    }
    if(flow.purpose==='admin'){
     const admin=await db.prepare('SELECT u.id,u.email FROM admin_google g JOIN users u ON u.id=g.user_id WHERE g.subject=? AND u.active=1').get(identity.subject);
     if(!admin||admin.email!==identity.email)throw fail('Administrator identity not linked.');
     const challenge=token(),csrf=token();
     await db.prepare('INSERT INTO google_admin_challenges(hash,user_id,csrf,expires) VALUES(?,?,?,?)').run(hash(challenge),admin.id,csrf,now+300000);
     setCookie(res,mfaCookie,challenge,300);redirect(res,'/admin/google-verify/');return true;
    }
    // Customer identity is independent of the admin users table.
    const profile=seal(JSON.stringify({email:identity.email,name:identity.name,company:'',country:'',saved:[],avatar:identity.avatar}),config.key);
    const id=randomUUID();
    await db.prepare('INSERT INTO customers(id,subject,profile,created,active) VALUES(?,?,?,?,1) ON CONFLICT(subject) DO NOTHING').run(id,identity.subject,profile,now);
    const account=await db.prepare('SELECT id,active,profile FROM customers WHERE subject=?').get(identity.subject);
    if(!account?.active)throw fail('Account unavailable.');
    const current=read(account);if(current.email!==identity.email||current.avatar!==identity.avatar){current.email=identity.email;current.avatar=identity.avatar;await db.prepare('UPDATE customers SET profile=? WHERE id=?').run(seal(JSON.stringify(current),config.key),account.id);}
    const raw=token(),csrf=token();await db.prepare('INSERT INTO customer_sessions(hash,customer_id,csrf,seen,expires) VALUES(?,?,?,?,?)').run(hash(raw),account.id,csrf,now,now+28800000);
    setCookie(res,sessionCookie,raw,28800);await store.log(null,'customer_google_login',account.id);redirect(res,'/account/');return true;
   }catch{await store.log(null,'google_signin_failed');redirect(res,'/account/?error=signin');return true;}
  }
  if(route==='/api/account/google/mfa'&&['GET','POST'].includes(req.method)){
   const raw=req.cookies[mfaCookie]||'',now=Date.now();const challenge=raw.length<=100&&raw?await db.prepare('SELECT c.*,u.totp_secret,u.last_counter,u.active,u.role FROM google_admin_challenges c JOIN users u ON u.id=c.user_id WHERE c.hash=? AND c.expires>?').get(hash(raw),now):null;
   if(!challenge?.active){json(res,401,{error:'Restart administrator sign-in.'});return true;}
   if(req.method==='GET'){json(res,200,{csrf:challenge.csrf});return true;}
   if(!await limit(req,res,'google-admin-mfa',5,900000))return true;
   if(!safeEqual(req.headers['x-csrf-token']||'',challenge.csrf)){json(res,403,{error:'Refresh the page.'});return true;}
   if(!await store.limit('google-mfa-user:'+challenge.user_id,5,900000)){res.setHeader('Retry-After','900');json(res,429,{error:'Too many attempts. Try again later.'});return true;}
   const data=bounded(await input(req,1000),['code']);const counter=typeof data.code==='string'?verifyTotp(unseal(challenge.totp_secret,config.key),data.code,challenge.last_counter):null;
   if(counter===null){json(res,401,{error:'Invalid authenticator code.'});return true;}
   const session=token(),csrf=token();
   const ok=await store.transaction(async()=>{
    const updated=await db.prepare('UPDATE users SET last_counter=? WHERE id=? AND active=1 AND last_counter<?').run(counter,challenge.user_id,counter);if(!updated.changes)return false;
    const deleted=await db.prepare('DELETE FROM google_admin_challenges WHERE hash=? AND expires>?').run(challenge.hash,Date.now());if(!deleted.changes)throw fail('Challenge expired.');
    await db.prepare('INSERT INTO sessions(hash,user_id,csrf,created,seen,expires) VALUES(?,?,?,?,?,?)').run(hash(session),challenge.user_id,csrf,now,now,now+28800000);
    await store.log(challenge.user_id,'google_admin_login');return true;
   });
   if(!ok){json(res,401,{error:'Use a fresh authenticator code.'});return true;}setCookie(res,mfaCookie,'',0);cookie(res,config.cookieName,session);json(res,200,{redirect:'/admin/'});return true;
  }
  if(route==='/api/account/header'&&req.method==='GET'){
   const s=await customer(req);if(!s){json(res,200,{signedIn:false});return true;}
   const {name,email,avatar}=read(s);
   json(res,200,{signedIn:true,name,email,avatar:googleAvatar(avatar),csrf:s.csrf});return true;
  }
  if(route==='/api/account/session'&&req.method==='GET'){
   const s=await requireCustomer(req,res,json);if(!s)return true;const profile=read(s);
   const rows=await db.prepare('SELECT e.id,e.status,e.created,e.payload FROM customer_enquiries c JOIN enquiries e ON e.id=c.enquiry_id WHERE c.customer_id=? ORDER BY e.created DESC LIMIT 100').all(s.customer_id);
   const enquiries=rows.map(r=>({id:r.id,status:r.status,created:r.created,items:JSON.parse(unseal(r.payload,config.key)).items.map(({id,quantity,unit})=>({id,quantity,unit}))}));
   json(res,200,{profile,csrf:s.csrf,enquiries});return true;
  }
  if(route==='/api/account/profile'&&req.method==='PUT'){
   const s=await requireCustomer(req,res,json);if(!s)return true;if(!await limit(req,res,'customer-profile',30,60000))return true;
   const data=bounded(await input(req,3000),[...names,'saved']);
   await store.transaction(async()=>{const current=read(await db.prepare('SELECT profile FROM customers WHERE id=?').get(s.customer_id));for(const name of names)if(Object.hasOwn(data,name))current[name]=field(data[name],120);if(Object.hasOwn(data,'saved')){if(!Array.isArray(data.saved)||data.saved.length>ids.size||data.saved.some(id=>!ids.has(id)))throw fail('Invalid saved categories.');current.saved=[...new Set(data.saved)];}await db.prepare('UPDATE customers SET profile=? WHERE id=? AND active=1').run(seal(JSON.stringify(current),config.key),s.customer_id);});json(res,200,{ok:true});return true;
  }
  if(route==='/api/account/logout'&&req.method==='POST'){
   const s=await requireCustomer(req,res,json);if(!s)return true;await db.prepare('DELETE FROM customer_sessions WHERE hash=?').run(s.hash);setCookie(res,sessionCookie,'',0);json(res,200,{ok:true});return true;
  }
  return false;
 }
 return {handle,customer,enabled,read};
}
