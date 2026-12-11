import {seedContent} from './content.mjs';
// Upgrade v3 / v3.1 snapshots without discarding other categories, leads or accounts.
export function migrateChilliesToFruits(content){
 if(!content?.products)return null;
 const seed=seedContent(),ids=seed.products.map(p=>p.id);
 const changed=content.products.length!==ids.length||content.products.some(p=>!ids.includes(p.id)||!Array.isArray(p.items))||Object.keys(seed.seo).some(route=>!content.seo?.[route]);
 if(!changed)return null;
 const next=structuredClone(content);
 next.products=seed.products.map(p=>{const old=next.products.find(v=>v.id===p.id);return old?{...old,items:Array.isArray(old.items)?old.items:p.items}:p;});
 const prior=next.seo||{};next.seo=Object.fromEntries(Object.keys(seed.seo).map(route=>[route,prior[route]||seed.seo[route]]));
 for(const entry of Object.values(next.seo))for(const key of ['title','description'])if(/chill(?:i|y)/i.test(entry[key]))entry[key]='';
 next.revision=(next.revision||0)+1;return next;
}
