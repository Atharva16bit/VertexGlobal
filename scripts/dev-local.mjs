import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { projectRoot } from '../server/config.mjs';
const dataDir=path.join(projectRoot,'data','development');
await mkdir(dataDir,{recursive:true,mode:0o700});
const keyFile=path.join(dataDir,'key');
try{await writeFile(keyFile,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});}catch(error){if(error.code!=='EEXIST')throw error;}
const key=(await readFile(keyFile,'utf8')).trim();
const env={...process.env,NODE_ENV:'development',DATA_KEY:key,DATA_DIR:dataDir,PUBLIC_SITE:'false',SITE_ORIGIN:'https://vertexglobals.in'};
for(const name of ['DATABASE_URL','DATABASE_PASSWORD','DATABASE_CA_CERT','RESEND_API_KEY','ENQUIRY_MAIL_FROM','ADMIN_SETUP_TOKEN_HASH','APP_ORIGIN','TRUSTED_PROXY_IPS','RENDER','RENDER_EXTERNAL_HOSTNAME','SUPABASE_AUTH_URL','SUPABASE_AUTH_PUBLISHABLE_KEY','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET'])delete env[name];
if(process.env.VG_DEV_SUPABASE_AUTH_URL||process.env.VG_DEV_SUPABASE_AUTH_PUBLISHABLE_KEY){env.SUPABASE_AUTH_URL=process.env.VG_DEV_SUPABASE_AUTH_URL||'';env.SUPABASE_AUTH_PUBLISHABLE_KEY=process.env.VG_DEV_SUPABASE_AUTH_PUBLISHABLE_KEY||'';}
const args=process.argv.includes('--setup')?['scripts/setup.mjs']:['server/index.mjs'];
const child=spawn(process.execPath,args,{cwd:projectRoot,env,stdio:'inherit'});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
child.on('exit',(code)=>{process.exitCode=code??1;});
