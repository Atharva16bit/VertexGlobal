import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createStaticServer} from './serve.mjs';
const context={window:{vertexCatalog:JSON.parse(await readFile(new URL('../dist/assets/catalog.json',import.meta.url),'utf8'))}};vm.runInNewContext(await readFile(new URL('../src/enquiry-security.js',import.meta.url),'utf8'),context);
const rules=context.window.vertexEnquirySecurity;
test('quantity allows business decimals but rejects tampering',()=>{for(const v of ['1','.1','0.001','1000000000'])assert.equal(rules.isQuantity(v),v!=='.1');for(const v of ['0','-1','NaN','Infinity','1e6','0.0001','1,000','1000000001','1'.repeat(1000)])assert.equal(rules.isQuantity(v),false)});
test('email validation bounds input without an ambiguous regex',()=>{assert.equal(rules.isEmail('buyer@example.com'),true);for(const v of ['a@@x.com','a@.com','a@x.','a@x','a\nb@x.com','a'.repeat(151)+'@x.com'])assert.equal(rules.isEmail(v),false)});
test('units are restricted to the selected product category',()=>{assert.equal(rules.isUnit('textiles','Metres'),true);assert.equal(rules.isUnit('onions','Metres'),false);assert.equal(rules.isUnit('__proto__','Kilograms'),false)});
test('HTML encoding makes malicious text inert at HTML sinks',()=>{assert.equal(rules.escapeHTML('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');assert.ok(!rules.escapeHTML("<script>'&").includes('<'))});
const server=await createStaticServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
test.after(()=>new Promise(resolve=>server.close(resolve)));
test('HTTP sends hardened headers and private noindex',async()=>{const r=await fetch(origin);assert.equal(r.status,200);assert.equal(r.headers.get('x-frame-options'),'DENY');assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.match(r.headers.get('x-robots-tag'),/noindex/);assert.equal(r.headers.get('cache-control'),'no-store')});
test('unknown pages return a real 404 with useful HTML',async()=>{const r=await fetch(origin+'/definitely-missing-page/');assert.equal(r.status,404);assert.match(await r.text(),/This page isn’t here/)});
test('canonical directory and index redirects preserve query filters',async()=>{for(const [p,to]of [['/products?sector=agriculture','/products/?sector=agriculture'],['/products/index.html','/products/'],['/index.html','/']]){const r=await fetch(origin+p,{redirect:'manual'});assert.equal(r.status,308);assert.equal(r.headers.get('location'),to)}});
test('server rejects write methods, dotfiles and traversal',async()=>{assert.equal((await fetch(origin+'/contact/',{method:'POST',body:'x'})).status,405);for(const p of ['/.env','/_headers','/%2e%2e%2fpackage.json','/%2fproducts','/assets/%00.jpg'])assert.equal((await fetch(origin+p)).status,403)});
test('HEAD returns metadata without a response body',async()=>{const r=await fetch(origin+'/products/',{method:'HEAD'});assert.equal(r.status,200);assert.equal(await r.text(),'')});
test('every JSON-LD block is allowed by the generated CSP hash',async()=>{const manifest=JSON.parse(await readFile(new URL('../docs/build-manifest.json',import.meta.url),'utf8'));const headers=await readFile(new URL('../dist/_headers',import.meta.url),'utf8');for(const page of manifest.pages){const name=page.path==='/'?'index.html':page.path.endsWith('/')?page.path.slice(1)+'index.html':page.path.slice(1);const html=await readFile(new URL('../dist/'+name,import.meta.url),'utf8');for(const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g))assert.ok(headers.includes('sha256-'+createHash('sha256').update(m[1]).digest('base64')))}});

test('home has one catalogue, immediately visible hero and a header enquiry entry point',async()=>{
 const html=await (await fetch(origin+'/')).text();
 assert.match(html,/<meta name="color-scheme" content="only light">/);
 assert.match(html,/id="enquiry-tray"/);assert.match(html,/class="account-nav" href="\/account\/"/);assert.doesNotMatch(html,/<script[^>]+(?:gsap|ScrollTrigger)/);
 assert.match(html,/class="enquiry-nav" href="\/contact\/"/);
 assert.equal([...html.matchAll(/class="product-grid home-products"/g)].length,1);
 assert.doesNotMatch(html,/class="handoff-categories"/);
 assert.match(html,/<img class="handoff-art-image" src="\/assets\/handoff-editorial.webp" srcset="\/assets\/handoff-editorial-small.webp 640w, \/assets\/handoff-editorial-800.webp 800w, \/assets\/handoff-editorial-960.webp 960w, \/assets\/handoff-editorial.webp 1254w"/);
 assert.match(html,/alt="Two hands pass a continuous indigo fabric ribbon/);
 for(const asset of ['handoff-editorial.webp','handoff-editorial-small.webp','handoff-editorial-800.webp','handoff-editorial-960.webp']){
  const response=await fetch(origin+'/assets/'+asset);assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/webp');
  const bytes=Buffer.from(await response.arrayBuffer());assert.equal(bytes.subarray(0,4).toString(),'RIFF');assert.equal(bytes.subarray(8,12).toString(),'WEBP');
 }
 assert.match(html,/aria-label="Toggle navigation menu"/);
 assert.match(html,/<h1>From Indian<br>hands to<br><em>yours\.<\/em><\/h1>/);
 const css=await (await fetch(origin+'/assets/styles.css')).text();
 assert.match(css,/color-scheme:only light/);
 const styleHash=createHash('sha256').update(css).digest('hex').slice(0,12);
 assert.ok(html.includes('/assets/styles.css?v='+JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version+'-'+styleHash),'stylesheet URL must change whenever its contents change');
 assert.match(css,/\.handoff-art\{position:absolute;z-index:0;[^}]*inset:0 0 0 auto/);
 assert.match(css,/\.handoff-art-image\{display:block;position:static;[^}]*opacity:1;visibility:visible/);
 assert.match(css,/\.handoff-art-mask::after\{content:"";[^}]*background:linear-gradient\(90deg/);
 assert.match(css,/\.handoff-art\{position:absolute;inset:auto 0 0;width:100%;height:100vw/);
 assert.match(css,/\.handoff-grid\{padding-bottom:calc\(100vw \+ 8px\)\}/);
 assert.match(css,/\.enquiry-tray/);
});

test("local preview serves the original Manrope font",async()=>{const r=await fetch(origin+"/assets/fonts/manrope-variable.woff");assert.equal(r.status,200);assert.equal(r.headers.get("content-type"),"font/woff");assert.equal(Buffer.from(await r.arrayBuffer()).subarray(0,4).toString(),"wOFF")});

test('account preview handles HTML API fallback without exposing a JSON parsing error',async()=>{
 const elements=new Map();
 const document={getElementById(id){if(!elements.has(id))elements.set(id,{hidden:true,disabled:false,textContent:'',addEventListener(){}});return elements.get(id);}};
 vm.runInNewContext(await readFile(new URL('../account/account.js',import.meta.url),'utf8'),{document,window:{vertexCatalog:[]},location:{search:''},URLSearchParams,fetch:async()=>new Response('<!doctype html><html></html>',{status:404,headers:{'Content-Type':'text/html'}})});
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(elements.get('account-message').textContent,/Account service is unavailable/);
 assert.equal(elements.get('account-login').hidden,false);
 assert.equal(elements.get('customer-google').disabled,true);
 assert.equal(elements.get('admin-google').disabled,true);
});
