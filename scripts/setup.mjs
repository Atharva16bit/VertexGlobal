import {readFile,writeFile,mkdir} from 'node:fs/promises';
import readline from 'node:readline/promises';
import {randomBytes} from 'node:crypto';
import path from 'node:path';
import {openManagedStore} from '../server/managed-store.mjs';
import {configuration} from '../server/config.mjs';
import {hashPassword,newTotpSecret,verifyTotp,seal} from '../server/security.mjs';
if(!process.stdin.isTTY)throw new Error('Run setup interactively in your terminal.');
const rl=readline.createInterface({input:process.stdin,output:process.stdout});
async function secret(question){rl.pause();process.stdout.write(question);return new Promise(resolve=>{let value='';const old=process.stdin.isRaw;process.stdin.setRawMode(true);process.stdin.resume();const handle=chunk=>{for(const c of chunk.toString()){if(c==='\u0003'){process.exit(1);}if(c==='\r'||c==='\n'){process.stdin.removeListener('data',handle);process.stdin.setRawMode(old||false);process.stdout.write('\n');rl.resume();resolve(value);return;}if(c==='\u007f'||c==='\b')value=value.slice(0,-1);else if(c>=' ')value+=c;}};process.stdin.on('data',handle);});}
let store;
try{
 let env='';try{env=await readFile('.env','utf8');}catch{}
 let key=process.env.DATA_KEY||env.match(/^DATA_KEY=([a-f0-9]{64})$/m)?.[1];
 if(!key){key=randomBytes(32).toString('hex');await writeFile('.env',`NODE_ENV=development\nSITE_ORIGIN=https://vertexglobals.in\nPUBLIC_SITE=false\nPORT=8000\nDATA_DIR=./data\nDATA_KEY=${key}\nTRUSTED_PROXY_IPS=\n`,{mode:0o600,flag:'wx'});console.log('Created private .env configuration. Keep DATA_KEY backed up separately.');}
 const directory=process.env.DATA_DIR||env.match(/^DATA_DIR=(.+)$/m)?.[1]||'./data';store=await openManagedStore({...configuration({...process.env,DATA_KEY:key}),dataDir:path.resolve(directory)});
 const email=(await rl.question('Administrator email: ')).trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>150)throw new Error('Enter a valid email.');
 const existing=(await store.db.prepare('SELECT id,role FROM users WHERE email=?').get(email));if(existing&&(await rl.question('This account exists. Reset password/MFA and revoke its sessions? Type RESET: '))!=='RESET')throw new Error('Cancelled.');
 const role=(await rl.question('Role (owner/manager/editor/sales/viewer) [owner]: ')).trim()||'owner';if(!['owner','editor','manager','sales','viewer'].includes(role))throw new Error('Invalid role.');
 if(!(await store.db.prepare("SELECT id FROM users WHERE role='owner' AND active=1").get())&&role!=='owner')throw new Error('The first account must be an owner.');
 if(existing?.role==='owner'&&role!=='owner'&&(await store.db.prepare("SELECT COUNT(*) AS n FROM users WHERE role='owner' AND active=1").get()).n<=1)throw new Error('Create another owner before changing the last owner to editor.');
 const password=await secret('New password (14–128 characters, hidden): ');const confirm=await secret('Confirm password (hidden): ');if(password!==confirm)throw new Error('Passwords differ.');
 const passwordHash=await hashPassword(password);const totpSecret=newTotpSecret();
 console.log('\nAdd this account to your authenticator app using manual entry. Do not share this key.');console.log('Account: Vertex Global ('+email+')');console.log('Secret: '+totpSecret);console.log('Type: time-based, 6 digits, 30 seconds, SHA-1.');
 const counter=verifyTotp(totpSecret,(await rl.question('Enter the current authenticator code to confirm: ')).trim());if(counter===null)throw new Error('Invalid authenticator code. Account not changed.');
 await store.transaction(async()=>{
 if(existing){(await store.db.prepare('UPDATE users SET password_hash=?,role=?,totp_secret=?,last_counter=?,active=1 WHERE id=?').run(passwordHash,role,seal(totpSecret,Buffer.from(key,'hex')),counter,existing.id));(await store.db.prepare('DELETE FROM sessions WHERE user_id=?').run(existing.id));}else (await store.db.prepare('INSERT INTO users(email,password_hash,role,totp_secret,last_counter) VALUES(?,?,?,?,?)').run(email,passwordHash,role,seal(totpSecret,Buffer.from(key,'hex')),counter));
 });
 if(!(await store.get('dummyHash')))(await store.set('dummyHash',await hashPassword(randomBytes(24).toString('hex'))));
 (await store.log(null,existing?'account_reset':'account_created'));store.close();console.log('\nAccount ready. Wait for the next authenticator code before signing in. Run npm start.');
}finally{store?.close();rl.close();}
