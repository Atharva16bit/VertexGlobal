import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const heroSource=readFileSync(new URL('../src/hero-motion.js',import.meta.url),'utf8');
const journeySource=readFileSync(new URL('../src/journey.js',import.meta.url),'utf8');
test('hero remains static with no animation dependency',()=>{const hero={dataset:{}};const window={};vm.runInNewContext(heroSource,{window,document:{querySelector:()=>hero}});window.vertexMountHandoff();assert.equal(hero.dataset.heroState,'static')});
function fixture(enhance=true){
 const ids=['onions','chillies','spices','jaggery','textiles'];
 const el=()=>({classes:new Set(),style:{removeProperty(){}},handlers:{},classList:{},addEventListener(k,f){this.handlers[k]=f},removeEventListener(k){delete this.handlers[k]}});
 const images=ids.map(id=>Object.assign(el(),{dataset:{journeyImage:id},complete:true,naturalWidth:1000}));
 const chapters=ids.map(id=>{const c=Object.assign(el(),{dataset:{journeyChapter:id},querySelector:()=>({textContent:id}),getBoundingClientRect:()=>({top:0,bottom:800})});c.classList={add:k=>c.classes.add(k),remove:k=>c.classes.delete(k),toggle:(k,v)=>v?c.classes.add(k):c.classes.delete(k)};return c});
 const label={textContent:'Onions'},root=el();root.classList={add:k=>root.classes.add(k),remove:k=>root.classes.delete(k)};
 root.querySelectorAll=s=>s==='[data-journey-chapter]'?chapters:images;root.querySelector=()=>label;
 const triggers=[],events={};let teardown;
 const ScrollTrigger={create(config){const t={...config,kill(){this.killed=true}};triggers.push(t);return t}};
 const gsap={registerPlugin(){},matchMedia:()=>({add(query,fn){assert.match(query,/prefers-reduced-motion: no-preference/);if(enhance)teardown=fn()},revert(){teardown?.()}}),to(el,props){el.opacity=props.opacity},killTweensOf(){}};
 vm.runInNewContext(journeySource,{window:{gsap,ScrollTrigger},ScrollTrigger,matchMedia:()=>({matches:false}),document:{querySelector:()=>root,querySelectorAll:()=>[]},addEventListener:(k,f)=>events[k]=f,innerHeight:800});
 return {root,images,chapters,triggers,label,events};
}
test('desktop scroll changes visual without hiding chapter content',()=>{const f=fixture();assert.equal(f.triggers.length,5);f.triggers[2].onEnter();assert.equal(f.label.textContent,'spices');assert.equal(f.images[2].opacity,1);assert.equal(f.chapters[2].classes.has('is-active'),true)});
test('mobile and reduced-motion branch does not create scroll triggers',()=>{const f=fixture(false);assert.equal(f.triggers.length,0);assert.equal(f.root.classes.size,0)});
test('cleanup removes desktop enhancement and all scroll triggers',()=>{const f=fixture();f.events.pagehide();assert.equal(f.root.classes.size,0);assert.ok(f.triggers.every(t=>t.killed));assert.ok(f.images.every(i=>!i.handlers.load))});
test('homepage contains all five real category links and no replay control',()=>{const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');assert.equal((html.match(/data-journey-chapter=/g)||[]).length,5);assert.ok(!html.includes('Replay animation'));for(const id of ['onions','chillies','spices','jaggery','textiles'])assert.ok(html.includes('href="/products/'+id+'/"'))});
