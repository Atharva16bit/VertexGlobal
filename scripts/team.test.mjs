import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createApplication} from '../server/app.mjs';
import {migrateRoles} from '../server/store.mjs';
import {token,hash,seal,newTotpSecret,totp,hashPassword} from '../server/security.mjs';
import {googleAvatar} from '../server/accounts.mjs';
import {cleanupFixture} from './test-fixture-cleanup.mjs';
test('legacy SQLite role migration preserves IDs, sessions, foreign keys and constraints',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'vg-role-migrate-'));const db=new DatabaseSync(path.join(dir,'database.sqlite'));
 try{
  db.exec("PRAGMA foreign_keys=ON; CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('owner','editor')),totp_secret TEXT NOT NULL,last_counter INTEGER NOT NULL DEFAULT -1,active INTEGER NOT NULL DEFAULT 1); CREATE TABLE sessions(user_id INTEGER REFERENCES users(id)); INSERT INTO users VALUES(7,'owner@example.com','pass','owner','secret',42,1); INSERT INTO sessions VALUES(7);");
  migrateRoles(db);migrateRoles(db);
  assert.equal(db.prepare('SELECT last_counter FROM users WHERE id=7').get().last_counter,42);
  assert.equal(db.prepare('SELECT user_id FROM sessions').get().user_id,7);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
  db.exec("INSERT INTO users(email,password_hash,role,totp_secret) VALUES('inbox@example.com','pass','sales','secret')");
  assert.throws(()=>db.exec("UPDATE users SET role='invented' WHERE id=7"));
 }finally{db.close();await cleanupFixture(dir);}
});
test('Google avatar allowlist rejects protocol, host and credentials spoofing',()=>{
 assert.equal(googleAvatar('https://lh3.googleusercontent.com/a/b'),'https://lh3.googleusercontent.com/a/b');
 for(const value of ['http://lh3.googleusercontent.com/a','https://lh3.googleusercontent.com.evil.test/a','https://evil.test/a','https://user:pass@lh3.googleusercontent.com/a','javascript:alert(1)'])assert.equal(googleAvatar(value),'');
});
test('five roles, owner 2FA, invitations, revocation and audit on isolated database',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'vg-team-'));const key=Buffer.alloc(32,12),config={production:false,port:0,siteOrigin:'https://vertexglobals.in',origin:'',dataDir:dir,key,cookieName:'vg_session',trustedProxies:[],publicSite:false};
 const app=await createApplication(config),db=app.store.db;
 try{
  await new Promise(r=>app.server.listen(0,'127.0.0.1',r));config.origin='http://127.0.0.1:'+app.server.address().port;
  const secret=newTotpSecret(),sessions={};
  const passwordHash=await hashPassword('fixture password not production');
  for(const role of ['owner','manager','editor','sales','viewer']){
   const row=await db.prepare('INSERT INTO users(email,password_hash,role,totp_secret) VALUES(?,?,?,?) RETURNING id').get(role+'@example.com',passwordHash,role,seal(role==='owner'?secret:newTotpSecret(),key));
   const raw=token(),csrf=token(),now=Date.now();await db.prepare('INSERT INTO sessions(hash,user_id,csrf,created,seen,expires) VALUES(?,?,?,?,?,?)').run(hash(raw),row.id,csrf,now,now,now+3600000);
   sessions[role]={id:row.id,cookie:'vg_session='+raw,csrf};
  }
  const request=(route,actor={},method='GET',body)=>fetch(config.origin+route,{method,headers:{Cookie:actor.cookie||'','X-CSRF-Token':actor.csrf||'',...(method==='GET'?{}:{Origin:config.origin,'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const matrix={overview:['owner','manager','editor','sales','viewer'],content:['owner','manager','editor'],media:['owner','manager','editor'],enquiries:['owner','manager','sales'],customers:['owner','manager'],releases:['owner','manager'],team:['owner'],integrations:['owner'],audit:['owner']};
  for(const [route,allowed] of Object.entries(matrix))for(const role of Object.keys(sessions))assert.equal((await request('/api/admin/'+route,sessions[role])).status,allowed.includes(role)?200:403,role+' '+route);
  for(const role of ['viewer','sales'])assert.equal((await request('/api/admin/content',sessions[role],'PUT',{})).status,403);
  for(const role of ['editor','sales','viewer'])assert.equal((await request('/api/admin/publish',sessions[role],'POST',{})).status,403);
  assert.equal((await request('/api/admin/team/invite',sessions.manager,'POST',{})).status,403);
  const owner=sessions.owner,code=totp(secret);
  assert.equal((await request('/api/admin/team/invite',owner,'POST',{email:'new@example.com',role:'owner',code})).status,400);
  assert.equal((await request('/api/admin/team/invite',owner,'POST',{email:'new@example.com',role:'sales',code:'invalid'})).status,403);
  const res=await request('/api/admin/team/invite',owner,'POST',{email:'new@example.com',role:'sales',code});
  assert.equal(res.status,201);const {url}=await res.json(),invite=new URL(url).hash.slice(1);
  assert.equal((await db.prepare('SELECT hash FROM team_invites').get()).hash,hash(invite));
  assert.equal((await request('/api/admin/team/invite',owner,'POST',{email:'other@example.com',role:'viewer',code})).status,403);
  const list=await (await request('/api/admin/team',owner)).json();assert.equal(list.invites.length,1);assert.equal(JSON.stringify(list).includes(invite),false);
  const start=await request('/api/invite/begin',{},'POST',{token:invite});assert.equal(start.status,200);
  const data=await start.json();assert.equal(data.role,'sales');assert.equal(data.email,'new@example.com');
  const challenge={cookie:start.headers.getSetCookie()[0].split(';')[0],csrf:data.csrf};
  assert.equal((await request('/api/invite/confirm',{...challenge,csrf:'forged'},'POST',{password:'new fixture password',code:totp(data.secret)})).status,403);
  assert.equal((await request('/api/invite/confirm',challenge,'POST',{password:'new fixture password',code:totp(data.secret)})).status,201);
  assert.equal((await request('/api/invite/begin',{},'POST',{token:invite})).status,403);
  assert.equal((await request('/api/invite/confirm',challenge,'POST',{password:'new fixture password',code:totp(data.secret)})).status,403);
  const created=await db.prepare('SELECT role,active FROM users WHERE email=?').get('new@example.com');assert.equal(created.role,'sales');assert.equal(created.active,1);
  const next=totp(secret,Math.floor(Date.now()/30000)+1);
  assert.equal((await request('/api/admin/team/'+owner.id,owner,'PUT',{role:'viewer',active:false,code:next})).status,403);
  assert.equal((await request('/api/admin/team/'+sessions.sales.id,owner,'PUT',{role:'viewer',active:false,code:next})).status,200);
  assert.equal((await request('/api/admin/overview',sessions.sales)).status,401);
  const events=await db.prepare('SELECT event FROM audit').all();for(const event of ['team_invited','team_member_created','team_access_changed'])assert.ok(events.some(e=>e.event===event));
  const response=await request('/account/');const html=await response.text();assert.doesNotMatch(html,/Administrator Google sign-in|Existing administrator sign-in|google-mfa-form/);assert.match(html,/header\.js/);
 }finally{await new Promise(r=>app.server.close(r));await cleanupFixture(dir);}
});
