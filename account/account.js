(() => {
'use strict';
const $=id=>document.getElementById(id);
const status=$('account-message');
let csrf='',data=null;
async function api(path,method='GET',body){
 const res=await fetch(path,{method,credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json',...(csrf?{'X-CSRF-Token':csrf}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const unavailable=()=>Object.assign(new Error('Account service is unavailable. Please try again later. You can still send a trade enquiry as a guest.'),{status:503});
 if(!res.headers.get('content-type')?.includes('application/json'))throw unavailable();
 let payload;try{payload=await res.json();}catch{throw unavailable();}
 if(!res.ok)throw Object.assign(new Error(payload.error||'Request failed.'),{status:res.status});return payload;
}
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function report(message){if(status)status.textContent=message;}
const catalog=window.vertexCatalog||[],labels=Object.fromEntries(catalog.map(c=>[c.id,c.name]));
function render(value){
 data=value;csrf=value.csrf;$('account-login').hidden=true;$('google-mfa-form').hidden=true;$('customer-workspace').hidden=false;
 for(const key of ['email','name','company','country'])$('customer-'+key).value=value.profile[key]||'';
 const stats=$('account-stats');stats.replaceChildren();
 for(const [label,count] of [['Recent enquiries',value.enquiries.length],['Awaiting contact',value.enquiries.filter(e=>e.status==='new').length],['Saved categories',value.profile.saved.length]]){const card=node('div',undefined,'account-stat');card.append(node('span',label),node('strong',String(count)));stats.append(card);}
 const list=$('customer-enquiries');list.replaceChildren();
 if(!value.enquiries.length)list.append(node('p','Your enquiries will appear here after you submit them while signed in.'));
 for(const entry of value.enquiries){
  const section=node('article',undefined,'account-enquiry');section.append(node('strong',entry.id),node('p',(({new:'Awaiting contact',contacted:'Contacted',closed:'Closed'})[entry.status]||entry.status)+' · '+new Date(entry.created).toLocaleDateString()));
  for(const item of entry.items)section.append(node('p',(labels[item.id]||item.id)+' · '+item.quantity+' '+item.unit));
  const link=node('a','Start a similar enquiry','text-link');link.href='/contact/';link.addEventListener('click',()=>{try{sessionStorage.setItem('vg-repeat-categories',JSON.stringify(entry.items.map(i=>i.id)));}catch{}});section.append(link);list.append(section);
 }
 const saved=$('saved-categories');saved.replaceChildren();
 for(const category of catalog){const label=node('label');const check=document.createElement('input');check.type='checkbox';check.value=category.id;check.checked=value.profile.saved.includes(category.id);label.append(check,node('span',category.name));saved.append(label);}
}
async function refresh(){render(await api('/api/account/session'));}
async function run(fn){try{await fn();}catch(e){report(e.message||'Unable to connect. Please try again.');}}
if(!status){
 // On the contact page, fill only empty fields from the signed-in profile.
 if($('name')&&$('company'))api('/api/account/session').then(({profile})=>{for(const key of ['name','company','email','country']){const f=$(key);if(f&&!f.value&&profile[key]){f.value=profile[key];f.dispatchEvent(new Event('change',{bubbles:true}));}}}).catch(()=>{});
 try{const repeat=JSON.parse(sessionStorage.getItem('vg-repeat-categories')||'null');if(Array.isArray(repeat)&&$('name')){sessionStorage.removeItem('vg-repeat-categories');for(const id of repeat){if(!Object.hasOwn(labels,id))continue;const box=$('category-'+id);if(box&&!box.checked){box.checked=true;box.dispatchEvent(new Event('change',{bubbles:true}));}}}}catch{}
 return;
}
$('customer-google').addEventListener('click',()=>location.assign('/api/account/google/start'));
$('admin-google').addEventListener('click',()=>location.assign('/api/account/google/start?mode=admin'));
$('google-mfa-form').addEventListener('submit',e=>{e.preventDefault();run(async()=>{const answer=await api('/api/account/google/mfa','POST',{code:$('google-code').value});location.assign(answer.redirect);});});
$('customer-profile').addEventListener('submit',e=>{e.preventDefault();run(async()=>{await api('/api/account/profile','PUT',Object.fromEntries(['name','company','country'].map(k=>[k,$('customer-'+k).value])));await refresh();report('Business profile saved.');});});
$('customer-saved').addEventListener('submit',e=>{e.preventDefault();run(async()=>{await api('/api/account/profile','PUT',{saved:[...$('saved-categories').querySelectorAll('input:checked')].map(i=>i.value)});await refresh();report('Saved categories updated.');});});
$('account-refresh').addEventListener('click',()=>run(refresh));
$('customer-logout').addEventListener('click',()=>run(async()=>{await api('/api/account/logout','POST',{});location.assign('/account/');}));
run(async()=>{const query=new URLSearchParams(location.search);
 if(query.has('error'))report('Sign-in could not be completed. Please try again or contact Vertex Global.');
 if(query.get('admin')==='verify'){const challenge=await api('/api/account/google/mfa');csrf=challenge.csrf;$('google-mfa-form').hidden=false;return;}
 try{await refresh();return;}catch(e){if(e.status===503){$('account-login').hidden=false;$('customer-google').disabled=true;$('admin-google').disabled=true;report(e.message);return;}if(e.status!==401)throw e;}
 $('account-login').hidden=false;const config=await api('/api/account/config');$('customer-google').disabled=!config.google;$('admin-google').disabled=!config.google;if(!config.google)report('Google sign-in is not enabled yet. You can still browse and send trade enquiries as a guest.');
});
})();
