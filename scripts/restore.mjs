import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {configuration} from '../server/config.mjs';
import {restoreBackup} from '../server/backup.mjs';
import {openStore} from '../server/store.mjs';
export function revokeRestoredSessions(db){
 const existing=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r=>r.name));
 db.exec('BEGIN');
 try{
  for(const table of ['sessions','customer_sessions','oauth_challenges','google_admin_challenges','setup_challenges','team_invites','invite_challenges']){
   if(existing.has(table))db.exec('DELETE FROM '+table);
  }
  db.exec('COMMIT');
 }catch(error){db.exec('ROLLBACK');throw error;}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [file,destination]=process.argv.slice(2);
 if(!file||!destination)throw new Error('Usage: npm run restore -- backup.vgbackup EMPTY_DESTINATION');
 const config=configuration();
 await restoreBackup(path.resolve(file),path.resolve(destination),config.key);
 const store=openStore(path.resolve(destination));
 try{
  if(store.db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw new Error('Database integrity check failed.');
  revokeRestoredSessions(store.db);
 }finally{store.close();}
 console.log('Restore verified in the new directory. All sessions and pending sign-in challenges revoked. For Supabase, import this vertex.sqlite into an empty replacement database using db:import and the same DATA_KEY. Changing DATA_DIR does not restore a remote database. Review the backup before reconnecting production.');
}
