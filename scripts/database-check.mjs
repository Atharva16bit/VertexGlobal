import {configuration} from '../server/config.mjs';
import {openManagedStore} from '../server/managed-store.mjs';
const config=configuration();
const store=await openManagedStore(config);
try{
 const tables=['users','enquiries','releases','media','enquiry_mail_outbox'];
 const counts={};for(const t of tables)counts[t]=(await store.db.prepare('SELECT COUNT(*) AS n FROM '+t).get()).n;
 console.log(JSON.stringify({connection:'ok',remote:store.remote,engine:store.engine,counts},null,2));
}finally{await store.close();}
