import {randomUUID} from 'node:crypto';
import {staffRoles} from './roles.mjs';
import {hash,token,safeEqual,hashPassword,newTotpSecret,verifyTotp,seal,unseal} from './security.mjs';
import {exact} from './content.mjs';
const DAY=86400000, TEN=600000;
const emailOf=value=>typeof value==='string'&&value.length<=150&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())?value.trim().toLowerCase():null;
const validToken=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);
const err=(status,message)=>Object.assign(new Error(message),{status});
let hashing=false;
export async function teamAction({route,req,res,s,store,config,input,json,limit}){
 const db=store.db;
 if(route==='/api/admin/team'&&req.method==='GET'){
  const accounts=await db.prepare('SELECT id,email,role,active FROM users ORDER BY id LIMIT 101').all();
  const invites=await db.prepare('SELECT id,email,role,expires FROM team_invites WHERE expires>? ORDER BY created DESC LIMIT 100').all(Date.now());
  json(res,200,{accounts:accounts.slice(0,100).map(a=>({id:a.id,email:a.email,role:a.role,active:Boolean(a.active),self:a.id===s.user_id})),hasMore:accounts.length>100,invites});return true;
 }
 const mutation=route.match(/^\/api\/admin\/team\/([1-9][0-9]{0,14})$/);
 const cancel=route.match(/^\/api\/admin\/team\/invites\/([a-f0-9-]{36})\/cancel$/);
 const invite=route==='/api/admin/team/invite'&&req.method==='POST';
 if(!invite&&!(mutation&&req.method==='PUT')&&!(cancel&&req.method==='POST'))return false;
 if(!await limit(req,res,'team-mutation',8,600000))return true;
 if(!await store.limit('team-owner:'+s.user_id,8,600000)){json(res,429,{error:'Too many team changes. Try later.'});return true;}
 const data=await input(req,2000);
 exact(data,invite?['email','role','code']:mutation?['role','active','code']:['code']);
 if(invite&&(!emailOf(data.email)||!staffRoles.includes(data.role)))throw err(400,'Invalid email or employee role.');
 if(mutation&&(!staffRoles.includes(data.role)||typeof data.active!=='boolean'))throw err(400,'Invalid employee role or status.');
 const result=await store.transaction(async()=>{
  const owner=await db.prepare('SELECT role,active,totp_secret,last_counter FROM users WHERE id=?').get(s.user_id);
  const current=await db.prepare('SELECT hash FROM sessions WHERE hash=? AND expires>? AND seen>?').get(s.hash,Date.now(),Date.now()-1800000);
  if(!owner?.active||owner.role!=='owner'||!current)throw err(403,'Owner session required.');
  const counter=verifyTotp(unseal(owner.totp_secret,config.key),data.code,owner.last_counter);
  if(counter===null)throw err(403,'Use a fresh owner authenticator code.');
  const updated=await db.prepare('UPDATE users SET last_counter=? WHERE id=? AND last_counter<?').run(counter,s.user_id,counter);
  if(!updated.changes)throw err(403,'Use a fresh owner authenticator code.');
  if(invite){
   const email=emailOf(data.email);
   if(await db.prepare('SELECT id FROM users WHERE email=?').get(email))throw err(409,'Account already exists. Manage its access instead.');
   const count=await db.prepare('SELECT COUNT(*) AS n FROM team_invites WHERE expires>?').get(Date.now());
   if(count.n>=100)throw err(409,'Invitation limit reached.');
   const raw=token(),id=randomUUID(),now=Date.now();
   const old=await db.prepare('SELECT id FROM team_invites WHERE email=?').get(email);
   if(old)await db.prepare('DELETE FROM invite_challenges WHERE invite_id=?').run(old.id);
   await db.prepare('INSERT INTO team_invites(id,email,role,hash,created,expires,creator) VALUES(?,?,?,?,?,?,?) ON CONFLICT(email) DO UPDATE SET id=excluded.id,role=excluded.role,hash=excluded.hash,created=excluded.created,expires=excluded.expires,creator=excluded.creator').run(id,email,data.role,hash(raw),now,now+DAY,s.user_id);
   await store.log(s.user_id,'team_invited',id);
   return {url:config.origin+'/admin/invite/#'+raw,expires:now+DAY};
  }
  if(cancel){
   await db.prepare('DELETE FROM invite_challenges WHERE invite_id=?').run(cancel[1]);
   const changed=await db.prepare('DELETE FROM team_invites WHERE id=?').run(cancel[1]);
   if(!changed.changes)throw err(404,'Invitation not found.');
   await store.log(s.user_id,'team_invite_cancelled',cancel[1]);return {ok:true};
  }
  const id=Number(mutation[1]),account=await db.prepare('SELECT id,role FROM users WHERE id=?').get(id);
  if(!account)throw err(404,'Account not found.');
  if(account.role==='owner'||id===s.user_id)throw err(403,'Owner access cannot be changed here.');
  await db.prepare('UPDATE users SET role=?,active=? WHERE id=?').run(data.role,data.active?1:0,id);
  await db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
  await db.prepare('DELETE FROM google_admin_challenges WHERE user_id=?').run(id);
  await store.log(s.user_id,'team_access_changed',id+':'+data.role+':'+(data.active?'active':'inactive'));
  return {ok:true};
 });
 json(res,invite?201:200,result);return true;
}
export async function acceptInvite({route,req,res,store,config,input,json,cookie,limit}){
 if(!route.startsWith('/api/invite/'))return false;
 if(req.method!=='POST'){json(res,405,{error:'Method not allowed.'});return true;}
 if(!await limit(req,res,'invitation',12,900000))return true;
 const db=store.db,data=await input(req,2500);
 if(route==='/api/invite/begin'){
  exact(data,['token']);
  if(!validToken(data.token))throw err(400,'Invalid invitation.');
  const invite=await db.prepare('SELECT id,email,role,expires FROM team_invites WHERE hash=? AND expires>?').get(hash(data.token),Date.now());
  if(!invite||!staffRoles.includes(invite.role))throw err(403,'Invitation is invalid or expired.');
  if(!await store.limit('invite-begin:'+invite.id,5,900000))throw err(429,'Too many attempts. Try later.');
  const raw=token(),csrf=token(),secret=newTotpSecret();
  await db.prepare('INSERT INTO invite_challenges(hash,invite_id,secret,csrf,expires) VALUES(?,?,?,?,?)').run(hash(raw),invite.id,seal(secret,config.key),csrf,Math.min(invite.expires,Date.now()+TEN));
  cookie(res,config.production?'__Host-vg_invite':'vg_invite',raw,600);
  json(res,200,{email:invite.email,role:invite.role,secret,csrf});return true;
 }
 if(route==='/api/invite/confirm'){
  exact(data,['password','code']);
  const raw=req.cookies[config.production?'__Host-vg_invite':'vg_invite']||'';
  if(!validToken(raw))throw err(403,'Invitation setup expired.');
  const key=hash(raw),challenge=await db.prepare('SELECT * FROM invite_challenges WHERE hash=? AND expires>?').get(key,Date.now());
  if(!challenge||!safeEqual(challenge.csrf,req.headers['x-csrf-token']||''))throw err(403,'Invitation setup expired.');
  if(!await store.limit('invite-confirm:'+key,5,600000))throw err(429,'Too many code attempts.');
  if(typeof data.password!=='string'||data.password.length<14||data.password.length>128)throw err(400,'Password must contain 14–128 characters.');
  const counter=verifyTotp(unseal(challenge.secret,config.key),data.code);
  if(counter===null)throw err(400,'Invalid authenticator code.');
  if(hashing)throw err(429,'Another account setup is processing.');
  hashing=true;let passwordHash;try{passwordHash=await hashPassword(data.password);}finally{hashing=false;}
  await store.transaction(async()=>{
   const current=await db.prepare('SELECT invite_id FROM invite_challenges WHERE hash=? AND expires>?').get(key,Date.now());
   if(!current)throw err(403,'Invitation setup expired.');
   const invitation=await db.prepare('DELETE FROM team_invites WHERE id=? AND expires>? RETURNING email,role,creator').get(current.invite_id,Date.now());
   if(!invitation||!staffRoles.includes(invitation.role))throw err(403,'Invitation has expired or was revoked.');
   if(await db.prepare('SELECT id FROM users WHERE email=?').get(invitation.email))throw err(409,'Account already exists.');
   const user=await db.prepare('INSERT INTO users(email,password_hash,role,totp_secret,last_counter) VALUES(?,?,?,?,?) RETURNING id').get(invitation.email,passwordHash,invitation.role,challenge.secret,counter);
   await db.prepare('DELETE FROM invite_challenges WHERE invite_id=?').run(current.invite_id);
   await store.log(invitation.creator,'team_member_created',user.id);
  });
  cookie(res,config.production?'__Host-vg_invite':'vg_invite','',0);
  json(res,201,{ok:true});return true;
 }
 json(res,404,{error:'Endpoint not found.'});return true;
}
