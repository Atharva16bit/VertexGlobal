import {mailConfiguration} from './enquiry-mail.mjs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export const projectRoot=fileURLToPath(new URL('../',import.meta.url));
export function configuration(env=process.env){
 const production=env.NODE_ENV==='production';
 const siteOrigin=env.SITE_ORIGIN||'https://vertexglobals.in';const parsed=new URL(siteOrigin);
 if(parsed.protocol!=='https:'||parsed.origin!==siteOrigin||parsed.username||parsed.password)throw new Error('SITE_ORIGIN must be a bare HTTPS origin.');
 const port=Number(env.PORT||8000);
 if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid PORT');
 if(!/^[a-f0-9]{64}$/i.test(env.DATA_KEY||''))throw new Error('Run npm run setup first: DATA_KEY is missing.');
 let databaseUrl=env.DATABASE_URL||'';
 if(databaseUrl){
  let url;try{url=new URL(databaseUrl);}catch{throw new Error('DATABASE_URL must be a PostgreSQL connection URI.');}
  if(env.DATABASE_PASSWORD){url.password=encodeURIComponent(env.DATABASE_PASSWORD);databaseUrl=url.href;}
  if(decodeURIComponent(url.password)==='[YOUR-DATABASE-PASSWORD]')throw new Error('Set DATABASE_PASSWORD to the Supabase database password.');
  if(!['postgres:','postgresql:'].includes(url.protocol)||!url.username||!url.password||url.pathname!='/postgres'||url.search||url.hash)throw new Error('Use a PostgreSQL URI with user, encoded password and /postgres, without query parameters.');
  if(production&&(!/^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname)||url.port!=='5432'))throw new Error('Use the Supabase session pooler on port 5432.');
 }
 if(production&&!databaseUrl)throw new Error('Production requires DATABASE_URL; local storage is temporary.');
 const databaseCa=env.DATABASE_CA_CERT||undefined;
 const setupTokenHash=env.ADMIN_SETUP_TOKEN_HASH||'';
 if(setupTokenHash&&!/^[a-f0-9]{64}$/.test(setupTokenHash))throw new Error('ADMIN_SETUP_TOKEN_HASH must be a SHA-256 hex digest.');
 const authUrl=env.SUPABASE_AUTH_URL||'',publishableKey=env.SUPABASE_AUTH_PUBLISHABLE_KEY||'';
 if(Boolean(authUrl)!==Boolean(publishableKey)||authUrl&&(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(authUrl)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)))throw new Error('Set the Supabase project HTTPS URL and publishable key together (never a secret or service-role key).');
 return {supabaseAuth:{url:authUrl,publishableKey},mail:mailConfiguration(env),databaseUrl,databaseCa,setupTokenHash,production,port,siteOrigin,origin:production?siteOrigin:(env.APP_ORIGIN||`http://localhost:${port}`),dataDir:path.resolve(env.DATA_DIR||path.join(projectRoot,'data')),key:Buffer.from(env.DATA_KEY,'hex'),cookieName:production?'__Host-vg_session':'vg_session',trustedProxies:(env.TRUSTED_PROXY_IPS||'').split(',').map(s=>s.trim()).filter(Boolean),publicSite:env.PUBLIC_SITE==='true'};
}
