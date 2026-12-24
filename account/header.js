(() => {
'use strict';
const link=document.querySelector('.account-nav');
if(!link)return;
const menu=document.createElement('div');
menu.className='customer-menu';menu.hidden=true;
const avatar=document.createElement('span');avatar.className='customer-avatar';
function element(tag,label){const el=document.createElement(tag);el.textContent=label;return el;}
let state=null;
async function refresh(){
 try{
  const response=await fetch('/api/account/header',{credentials:'same-origin',cache:'no-store'});
  if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))return;
  state=await response.json();if(!state.signedIn)return;
  const name=state.name||state.email||'Customer';
  avatar.textContent=name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'C';
  const img=document.createElement('img');img.alt='';img.referrerPolicy='no-referrer';img.width=42;img.height=42;
  if(state.avatar){
   try{const url=new URL(state.avatar);if(url.origin==='https://lh3.googleusercontent.com'){img.addEventListener('load',()=>avatar.replaceChildren(img),{once:true});img.src=url.href;}}catch{}
  }
  link.replaceChildren(avatar);link.setAttribute('aria-expanded','false');link.setAttribute('aria-controls','customer-menu');
  link.setAttribute('aria-label','Account menu for '+name);menu.id='customer-menu';
  menu.replaceChildren(element('strong',name),element('span',state.email));
  for(const [label,href] of [['My account','/account/'],['My enquiries','/account/#customer-enquiries'],['Saved products','/account/#customer-saved']]){
   const item=element('a',label);item.href=href;menu.append(item);
  }
  const logout=element('button','Sign out');logout.type='button';
  logout.addEventListener('click',async()=>{
   logout.disabled=true;
   try{const res=await fetch('/api/account/logout',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':state.csrf},body:'{}'});if(!res.ok)throw Error();location.assign('/account/');}catch{logout.disabled=false;logout.textContent='Retry sign out';}
  });menu.append(logout);link.parentElement.append(menu);
  link.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;event.preventDefault();toggle(menu.hidden);});
  document.addEventListener('click',event=>{if(!menu.contains(event.target)&&!link.contains(event.target))toggle(false);});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!menu.hidden){toggle(false);link.focus();}});
 }catch{/* Public static preview and failed requests keep the normal account link. */}
}
function toggle(open){menu.hidden=!open;link.setAttribute('aria-expanded',String(open));}
refresh();
})();
