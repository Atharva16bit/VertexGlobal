import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
const script=await readFile(new URL('../src/enquiry-submit.js',import.meta.url),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({ok=true}={}){
 let click,resolveToken,posts=0,cleared=0,navigation='';
 const button={disabled:false,textContent:'Send enquiry',addEventListener(_,fn){click=fn}};
 const status={textContent:''};
 const form={addEventListener(){},querySelectorAll(){return []}};
 const token=new Promise(resolve=>resolveToken=resolve);
 const fetch=async(url)=>{if(url.endsWith('/token'))return token;posts++;return {ok,json:async()=>ok?{}:{error:'Try again'}}};
 const context={document:{querySelector(s){return {'#quote-form':form,'#submit-enquiry':button,'#submission-status':status}[s]},getElementById(){return {value:'fixture',checked:true}}},fetch,crypto:{randomUUID:()=> 'fixture-key'},window:{dispatchEvent(e){if(e.type==='vertex:enquiry-submitted')cleared++}},Event,location:{assign(url){navigation=url}}};
 vm.runInNewContext(script,context);
 return {click:()=>click(),token:()=>resolveToken({ok:true,json:async()=>({token:'test-csrf'})}),result:()=>({posts,cleared,navigation,disabled:button.disabled,status:status.textContent})};
}
test('double click before token resolves sends only one enquiry and clears only after success',async()=>{
 const f=fixture();const a=f.click(),b=f.click();assert.equal(f.result().disabled,true);assert.equal(f.result().posts,0);assert.equal(f.result().cleared,0);f.token();await Promise.all([a,b]);assert.equal(f.result().posts,1);assert.equal(f.result().cleared,1);assert.equal(f.result().navigation,'/thank-you/');assert.equal(f.result().disabled,true);
});
test('failed submission retains draft and re-enables retry',async()=>{
 const f=fixture({ok:false});const a=f.click();f.token();await a;await tick();assert.equal(f.result().cleared,0);assert.equal(f.result().navigation,'');assert.equal(f.result().disabled,false);assert.match(f.result().status,/form details remain available/);
});
