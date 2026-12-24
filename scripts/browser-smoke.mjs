// Browser smoke checks only use a fresh local database and never send remote requests.
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {chromium,firefox,webkit} from 'playwright';
import {createApplication} from '../server/app.mjs';

const root=await mkdtemp(path.join(tmpdir(),'vg-browser-'));
const config={production:false,origin:'http://127.0.0.1',siteOrigin:'https://vertexglobals.in',key:randomBytes(32),dataDir:root,cookieName:'vg_session',trustedProxies:[],publicSite:false};
const app=await createApplication(config);
const engines={chromium,firefox,webkit};
const names=(process.env.VG_BROWSER_ENGINES||'chromium,firefox,webkit').split(',');
const sizes=[{width:320,height:640},{width:390,height:844},{width:768,height:1024},{width:1440,height:900},{width:1920,height:1080}];
const routes=['/','/products/','/products/onions/','/quality-trade/','/about/','/contact/','/account/','/admin/'];
let completed=0;
try{
 await new Promise((resolve,reject)=>{app.server.once('error',reject);app.server.listen(0,'127.0.0.1',resolve);});
 config.origin='http://127.0.0.1:'+app.server.address().port;
 for(const name of names){
  assert.ok(engines[name],'Unknown browser engine: '+name);
  const browser=await engines[name].launch({headless:true,...(name==='chromium'&&process.env.VG_CHROMIUM_PATH?{executablePath:process.env.VG_CHROMIUM_PATH}:{})});
  try{
   for(const viewport of sizes){
    const context=await browser.newContext({viewport,reducedMotion:'reduce'});
    try{
     await context.route('**/*',route=>route.request().url().startsWith(config.origin+'/')?route.continue():route.abort());
     const page=await context.newPage(),errors=[];
     page.on('pageerror',error=>errors.push(error.message));
     page.on('response',response=>{
      const url=new URL(response.url());
      if(url.origin===config.origin&&(response.status()>=500||(url.pathname.startsWith('/assets/')&&response.status()>=400)))errors.push('HTTP '+response.status()+' '+url.pathname);
     });
     for(const route of routes){
      errors.length=0;
      const response=await page.goto(config.origin+route,{waitUntil:'load'});
      const label=name+' '+viewport.width+' '+route;
      assert.equal(response?.status(),200,label);
      await page.evaluate(()=>document.fonts.ready);
      if(route==='/'){
       const hero=page.locator('img[src*="handoff-editorial"]');
       await hero.waitFor({state:'visible'});
       await hero.evaluate(img=>img.decode());
       const bounds=await hero.boundingBox();
       assert.ok(bounds?.width>0&&bounds?.height>0,label+' missing hero');
       const menu=page.locator('#menu-toggle');
       if(await menu.isVisible()){
        await menu.click();
        assert.equal(await menu.getAttribute('aria-expanded'),'true',label+' mobile nav');
        await menu.click();
       }
      }
      if(route==='/account/')await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor();
      const state=await page.evaluate(()=>({
       overflow:Math.max(document.body.scrollWidth,document.documentElement.scrollWidth)-innerWidth,
       broken:[...document.images].filter(img=>img.complete&&!img.naturalWidth).map(img=>img.getAttribute('src')),
       navigationMs:Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd),
       bytes:performance.getEntriesByType('resource').reduce((total,item)=>total+item.transferSize,0)
      }));
      assert.ok(state.overflow<=2,label+' horizontal overflow: '+state.overflow);
      assert.deepEqual(state.broken,[],label+' broken images');
      assert.deepEqual(errors,[],label+' uncaught JavaScript errors');
      completed++;
      if(route==='/')console.log(JSON.stringify({engine:name,viewport:viewport.width,...state}));
     }
    }finally{await context.close();}
   }
  }finally{await browser.close();}
 }
 console.log('Browser smoke passed: '+completed+' page/viewport checks.');
}finally{
 await new Promise(resolve=>app.server.close(resolve));
 await rm(root,{recursive:true,force:true,maxRetries:8,retryDelay:250});
}
