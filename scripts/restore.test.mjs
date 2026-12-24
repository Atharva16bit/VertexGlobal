import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {revokeRestoredSessions} from './restore.mjs';

test('restored database revokes all sessions and challenges without deleting durable data',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const ephemeral=['sessions','customer_sessions','oauth_challenges','google_admin_challenges','setup_challenges'];
  const durable=['users','customers','admin_google','enquiries','releases','media','state'];
  for(const table of [...ephemeral,...durable])db.exec('CREATE TABLE '+table+'(value TEXT); INSERT INTO '+table+" VALUES('fixture');");
  revokeRestoredSessions(db);
  for(const table of ephemeral)assert.equal(db.prepare('SELECT COUNT(*) AS n FROM '+table).get().n,0);
  for(const table of durable)assert.equal(db.prepare('SELECT COUNT(*) AS n FROM '+table).get().n,1);
 }finally{db.close();}
});
test('legacy backups without account tables can still revoke sessions',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec("CREATE TABLE sessions(hash TEXT); INSERT INTO sessions VALUES('fixture');");
  revokeRestoredSessions(db);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n,0);
 }finally{db.close();}
});
