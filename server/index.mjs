import {configuration} from './config.mjs';
import {createApplication} from './app.mjs';
import {createBackup} from './backup.mjs';
const config=configuration();const app=await createApplication(config);
let backupBusy=false;
async function dailyBackup(){if(backupBusy||!app.store.db.prepare('SELECT COUNT(*) AS n FROM users').get().n)return;if(Date.now()-(app.store.get('lastBackup')||0)<86400000)return;backupBusy=true;try{await createBackup(app.store,config);app.store.log(null,'daily_backup');}catch{console.error('Backup failed. Review server storage and backup configuration.');}finally{backupBusy=false;}}
const timer=setInterval(dailyBackup,3600000);timer.unref();
app.server.listen(config.port,config.production?'0.0.0.0':'127.0.0.1',()=>{console.log(`Vertex Global: ${config.origin} | Admin: ${config.origin}/admin/`);dailyBackup();});
app.server.on('close',()=>clearInterval(timer));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>app.server.close(()=>process.exit(0)));
