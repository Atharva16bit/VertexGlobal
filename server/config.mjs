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
 return {mail:mailConfiguration(env),production,port,siteOrigin,origin:production?siteOrigin:(env.APP_ORIGIN||`http://localhost:${port}`),dataDir:path.resolve(env.DATA_DIR||path.join(projectRoot,'data')),key:Buffer.from(env.DATA_KEY,'hex'),cookieName:production?'__Host-vg_session':'vg_session',trustedProxies:(env.TRUSTED_PROXY_IPS||'').split(',').map(s=>s.trim()).filter(Boolean),publicSite:env.PUBLIC_SITE==='true'};
}

