import {DatabaseSync,backup} from 'node:sqlite';
import {mkdirSync,chmodSync} from 'node:fs';
import path from 'node:path';
export function openStore(directory){
 mkdirSync(directory,{recursive:true,mode:0o700});
 const db=new DatabaseSync(path.join(directory,'vertex.sqlite'),{timeout:5000});
 chmodSync(directory,0o700);chmodSync(path.join(directory,'vertex.sqlite'),0o600);
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('owner','editor')),totp_secret TEXT NOT NULL,last_counter INTEGER NOT NULL DEFAULT -1,active INTEGER NOT NULL DEFAULT 1);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),csrf TEXT NOT NULL,created INTEGER NOT NULL,seen INTEGER NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS state(key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,at INTEGER NOT NULL,actor INTEGER,event TEXT NOT NULL,entity TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS enquiries(id TEXT PRIMARY KEY,payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'new',created INTEGER NOT NULL,idempotency TEXT UNIQUE NOT NULL,receipt_hash TEXT NOT NULL,receipt_expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS releases(id TEXT PRIMARY KEY,created INTEGER NOT NULL,actor INTEGER NOT NULL,snapshot TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY,filename TEXT NOT NULL,created INTEGER NOT NULL,actor INTEGER NOT NULL);
 `);
 return {db,get(key){const row=db.prepare('SELECT value FROM state WHERE key=?').get(key);return row?JSON.parse(row.value):null;},set(key,value){db.prepare('INSERT INTO state(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(value));},log(actor,event,entity=''){db.prepare('INSERT INTO audit(at,actor,event,entity) VALUES(?,?,?,?)').run(Date.now(),actor??null,event,String(entity).slice(0,120));},limit(key,max,period){const now=Date.now();db.prepare('INSERT INTO limits(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires<=? THEN 1 ELSE count+1 END,expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END').run(key,now+period,now,now);return db.prepare('SELECT count FROM limits WHERE key=?').get(key).count<=max;},prune(){const now=Date.now();db.prepare('DELETE FROM sessions WHERE expires<? OR seen<?').run(now,now-30*60*1000);db.prepare('DELETE FROM limits WHERE expires<?').run(now);},async backup(file){await backup(db,file);},close(){db.close();}};
}
