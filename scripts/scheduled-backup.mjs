import { configuration,projectRoot } from '../server/config.mjs';
import { openManagedStore } from '../server/managed-store.mjs';
import { createBackup } from '../server/backup.mjs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
const requested=process.env.VG_BACKUP_DIR;
if(!requested||!path.isAbsolute(requested))throw new Error('VG_BACKUP_DIR must point to an existing external backup directory.');
const directory=await realpath(requested);
if(!(await stat(directory)).isDirectory())throw new Error('Backup destination is not a directory.');
const relative=path.relative(await realpath(projectRoot),directory);
if(!relative||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative)))throw new Error('Store backups outside the project.');
const config=configuration();
if(!config.databaseUrl)throw new Error('Scheduled production backups require an explicit remote database.');
const store=await openManagedStore(config);
try{
 await createBackup(store,config,{directory});
 console.log(JSON.stringify({event:'encrypted_backup_complete',at:new Date().toISOString()}));
}finally{await store.close();}
