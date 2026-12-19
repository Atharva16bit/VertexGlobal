import path from 'node:path';
import {configuration} from '../server/config.mjs';
import {restoreBackup} from '../server/backup.mjs';
import {openStore} from '../server/store.mjs';
const [file,destination]=process.argv.slice(2);if(!file||!destination)throw new Error('Usage: npm run restore -- backup.vgbackup EMPTY_DESTINATION');
const config=configuration();await restoreBackup(path.resolve(file),path.resolve(destination),config.key);const store=openStore(path.resolve(destination));if(store.db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw new Error('Database integrity check failed.');store.db.exec('DELETE FROM sessions');store.close();console.log('Restore verified in the new directory. All sessions revoked. For Supabase, import this vertex.sqlite into an empty replacement database using db:import and the same DATA_KEY. Changing DATA_DIR does not restore a remote database. Review the backup before reconnecting production.');
