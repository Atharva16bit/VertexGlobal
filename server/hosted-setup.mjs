import {hash,token,safeEqual,hashPassword,newTotpSecret,verifyTotp,seal,unseal} from './security.mjs';
import {exact} from './content.mjs';

let hashing=false;
export async function handleSetup({req,res,route,store,config,input,json,cookie,limit}){
 if(!route.startsWith('/api/setup/'))return false;
 const ready=typeof config.setupTokenHash==='string'&&/^[a-f0-9]{64}$/.test(config.setupTokenHash);
 const count=await store.db.prepare('SELECT COUNT(*) AS n FROM users').get();
 if(!ready||count.n||await store.get('setupCompleted')){json(res,404,{error:'Initial account setup is unavailable.'});return true;}
 if(config.production&&!store.remote){json(res,503,{error:'Configure the persistent PostgreSQL database before hosted owner setup.'});return true;}
 if(route==='/api/setup/status'&&req.method==='GET'){json(res,200,{available:true,durable:store.remote});return true;}
 if(req.method!=='POST'){json(res,405,{error:'Method not allowed.'});return true;}
 if(!await limit(req,res,'setup',8,900000))return true;
 const data=await input(req,2500);
 if(route==='/api/setup/begin'){
  exact(data,['setupToken','email']);
  if(typeof data.setupToken!=='string'||data.setupToken.length<43||data.setupToken.length>128||!safeEqual(hash(data.setupToken),config.setupTokenHash)){
   json(res,403,{error:'Invalid setup token.'});return true;
  }
  const email=typeof data.email==='string'?data.email.trim().toLowerCase():'';
  if(email.length>150||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email))throw Object.assign(new Error('Invalid email address.'),{status:400});
  const raw=token(),csrf=token(),secret=newTotpSecret();
  await store.db.prepare('INSERT INTO setup_challenges(hash,email,secret,csrf,expires) VALUES(?,?,?,?,?)').run(hash(raw),email,seal(secret,config.key),csrf,Date.now()+600000);
  cookie(res,'vg_setup',raw,600);
  json(res,200,{email,secret,csrf,account:'Vertex Global ('+email+')',expiresIn:600});return true;
 }
 if(route==='/api/setup/confirm'){
  exact(data,['password','code']);
  const raw=req.cookies.vg_setup||'';
  const challenge=raw.length<=100?await store.db.prepare('SELECT * FROM setup_challenges WHERE hash=?').get(hash(raw)):null;
  if(!challenge||challenge.expires<Date.now()||!safeEqual(req.headers['x-csrf-token']||'',challenge.csrf)){
   json(res,403,{error:'Setup session expired. Start again.'});return true;
  }
  if(!await store.limit('setup-code:'+hash(raw),5,600000)){json(res,429,{error:'Too many code attempts. Start again.'});return true;}
  const counter=verifyTotp(unseal(challenge.secret,config.key),data.code);
  if(counter===null){json(res,400,{error:'Invalid authenticator code. Check device time and try a fresh code.'});return true;}
  if(typeof data.password!=='string'||data.password.length<14||data.password.length>128){json(res,400,{error:'Password must contain 14–128 characters.'});return true;}
  if(hashing){json(res,429,{error:'Another account setup is processing. Try again shortly.'});return true;}
  hashing=true;
  let passwordHash,dummy;
  try{passwordHash=await hashPassword(data.password);dummy=await hashPassword(token());}finally{hashing=false;}
  const created=await store.transaction(async()=>{
   if((await store.db.prepare('SELECT COUNT(*) AS n FROM users').get()).n)return false;
   const current=await store.db.prepare('SELECT expires FROM setup_challenges WHERE hash=?').get(hash(raw));
   if(!current||current.expires<Date.now())return false;
   await store.db.prepare("INSERT INTO users(email,password_hash,role,totp_secret,last_counter) VALUES(?,?,'owner',?,?)").run(challenge.email,passwordHash,challenge.secret,counter);
   await store.set('dummyHash',dummy);
   await store.set('setupCompleted',Date.now());
   await store.db.prepare('DELETE FROM setup_challenges').run();
   await store.log(null,'hosted_owner_created');return true;
  });
  if(!created){json(res,409,{error:'Account setup was already completed or expired.'});return true;}
  cookie(res,'vg_setup','',0);json(res,201,{ok:true,message:'Owner created. Wait for the next authenticator code, then sign in.'});return true;
 }
 json(res,404,{error:'Endpoint not found.'});return true;
}
