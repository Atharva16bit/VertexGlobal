import {mkdir,readFile,writeFile,readdir,rm,stat,rename,mkdtemp} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {seal,unseal} from './security.mjs';
export async function createBackup(store,config,{directory=path.join(config.dataDir,'backups')}={}){await mkdir(directory,{recursive:true,mode:0o700});
 const scratch=await mkdtemp(path.join(tmpdir(),'vertex-backup-'));const temp=path.join(scratch,'vertex.sqlite');const pending=path.join(directory,randomUUID()+'.partial');
 try{await store.backup(temp);
 let total=(await stat(temp)).size;if(total>250*1024*1024)throw new Error('Backup exceeds single-instance size limit. Configure managed backups.');const files={'vertex.sqlite':(await readFile(temp)).toString('base64')};
 async function walk(dir){for(const entry of await readdir(path.join(config.dataDir,dir),{withFileTypes:true}).catch(()=>[])){const relative=dir+'/'+entry.name;if(entry.isDirectory())await walk(relative);else if(entry.isFile()){const bytes=await readFile(path.join(config.dataDir,relative));total+=bytes.length;if(total>250*1024*1024)throw new Error('Backup exceeds single-instance size limit. Configure managed backups.');files[relative]=bytes.toString('base64');}}}
 if(!store.remote){await walk('uploads');await walk('releases');}const file=path.join(directory,'vertex-'+new Date().toISOString().replace(/[:.]/g,'-')+ '-' + randomUUID()+'.vgbackup');await writeFile(pending,seal(JSON.stringify({format:1,created:Date.now(),files}),config.key),{mode:0o600,flag:'wx'});await rename(pending,file);await store.set('lastBackup',Date.now());return file;}finally{await rm(scratch,{recursive:true,force:true,maxRetries:5,retryDelay:200});await rm(pending,{force:true});}
}
export async function restoreBackup(file,destination,key){
 const bundle=JSON.parse(unseal(await readFile(file,'utf8'),key));if(bundle.format!==1||!bundle.files?.['vertex.sqlite'])throw new Error('Invalid backup.');
 await mkdir(destination,{recursive:true,mode:0o700});if((await readdir(destination)).length)throw new Error('Restore destination must be empty.');
 for(const [relative,encoded]of Object.entries(bundle.files)){if(relative.includes('\\')||relative.startsWith('/')||relative.split('/').some(s=>s==='..'||s.startsWith('.'))||!(relative==='vertex.sqlite'||relative.startsWith('uploads/')||relative.startsWith('releases/')))throw new Error('Unsafe backup path.');const target=path.join(destination,relative);await mkdir(path.dirname(target),{recursive:true,mode:0o700});await writeFile(target,Buffer.from(encoded,'base64'),{mode:0o600});}
}
