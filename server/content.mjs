import {categories,business} from '../src/catalog.mjs';
const ids=categories.map(p=>p.id);
export const seedContent=()=>({revision:0,products:categories.map(p=>({id:p.id,items:p.items,headline:p.headline,description:p.description,short:p.short,packing:p.packing,alt:p.alt,image:`/assets/${p.id}.webp`,specs:p.specs,faq:p.faq})),seo:Object.fromEntries(['/', '/products/',...ids.map(id=>`/products/${id}/`),'/quality-trade/','/about/','/contact/','/privacy/'].map(route=>[route,{title:'',description:''}]))});
export function text(value,min,max,label){if(typeof value!=='string'||value.trim().length<min||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))throw new Error(`Invalid ${label}`);return value.trim();}
export function exact(value,allowed){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!allowed.includes(k)))throw new Error('Unexpected fields');}
export function validateContent(input,media=[]){
 exact(input,['revision','products','seo']);
 if(!Number.isInteger(input.revision)||input.revision<0||!Array.isArray(input.products)||input.products.length!==ids.length)throw new Error('Invalid content structure');
 const products=ids.map(id=>{
 const p=input.products.find(p=>p?.id===id);exact(p,['id','items','headline','description','short','packing','alt','image','specs','faq']);
 if(!Array.isArray(p.items)||p.items.length<1||p.items.length>20)throw new Error('Invalid product list');
 const items=p.items.map(v=>text(v,2,100,'product name'));if(new Set(items.map(v=>v.toLowerCase())).size!==items.length)throw new Error('Duplicate product names');
 const result={id,items};for(const [k,min,max]of [['headline',5,160],['description',30,500],['short',10,220],['packing',10,1000],['alt',5,220]])result[k]=text(p[k],min,max,k);
 if(p.image!==`/assets/${id}.webp`&&!media.includes(p.image))throw new Error('Choose an uploaded image');result.image=p.image;
 for(const k of ['specs','faq']){if(!Array.isArray(p[k])||p[k].length<2||p[k].length>8)throw new Error(`Invalid ${k}`);result[k]=p[k].map(pair=>{if(!Array.isArray(pair)||pair.length!==2)throw new Error('Invalid content pair');return [text(pair[0],2,160,k),text(pair[1],3,800,k)];});}
 return result;
 });
 const routes=Object.keys(seedContent().seo);exact(input.seo,routes);const seo={};
 for(const route of routes){const p=input.seo[route];exact(p,['title','description']);seo[route]={title:text(p.title,0,70,'SEO title'),description:text(p.description,0,180,'SEO description')};if(seo[route].title&&seo[route].title.length<12)throw new Error('SEO title too short');if(seo[route].description&&seo[route].description.length<30)throw new Error('SEO description too short');}
 const filled=Object.values(seo).map(p=>p.title).filter(Boolean);if(new Set(filled).size!==filled.length)throw new Error('Duplicate SEO titles');
 return {revision:input.revision,products,seo};
}
export function validateEnquiry(input){
 exact(input,['name','company','email','country','destination','timeline','message','items','consent','website','idempotency']);
 if(input.website||input.consent!==true)throw new Error('Invalid submission');
 const result={};for(const [k,min,max]of [['name',2,100],['company',2,150],['email',3,150],['country',2,100],['destination',0,150],['timeline',0,100],['message',0,2000]])result[k]=text(input[k],min,max,k);
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email))throw new Error('Invalid email');
 if(!Array.isArray(input.items)||input.items.length<1||input.items.length>ids.length)throw new Error('Select products');
 const seen=new Set();result.items=input.items.map(p=>{exact(p,['id','quantity','unit','specification','packaging']);if(!ids.includes(p.id)||seen.has(p.id))throw new Error('Invalid category');seen.add(p.id);if(typeof p.quantity!=='string'||p.quantity.length>30||!/^\d+(?:\.\d{1,3})?$/.test(p.quantity)||Number(p.quantity)<=0||Number(p.quantity)>1e9)throw new Error('Invalid quantity');const category=categories.find(c=>c.id===p.id);if(!category.units.includes(p.unit))throw new Error('Invalid unit');return {id:p.id,quantity:p.quantity,unit:p.unit,specification:text(p.specification,0,500,'specification'),packaging:text(p.packaging,0,200,'packaging')};});
 if(typeof input.idempotency!=='string'||!/^[a-f0-9-]{36}$/.test(input.idempotency))throw new Error('Invalid request identifier');
 return {...result,idempotency:input.idempotency};
}
