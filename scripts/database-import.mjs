import path from 'node:path';
import {configuration} from '../server/config.mjs';
import {openManagedStore} from '../server/managed-store.mjs';
import {importLocalDatabase} from '../server/database-import.mjs';
const args=process.argv.slice(2);
if(args.length!==2||args[0]!=='--source')throw new Error('Usage: npm run db:import -- --source PATH_TO_OFFLINE_VERTEX_SQLITE');
const config=configuration();if(!config.databaseUrl)throw new Error('Configure DATABASE_URL for the empty destination.');
const store=await openManagedStore(config);
try{console.log('Import complete:',await importLocalDatabase(store,path.resolve(args[1]),config.key));}finally{await store.close();}
