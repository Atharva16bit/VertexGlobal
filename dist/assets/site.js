window.vertexCatalog=[{"id":"onions","name":"Onions","units":["Metric tonnes","Kilograms"],"items":["Fresh onions"]},{"id":"fruits","name":"Fruits","units":["Metric tonnes","Kilograms"],"items":["Fresh pomegranate"]},{"id":"cereals","name":"Cereals","units":["Metric tonnes","Kilograms"],"items":["Basmati rice","Non-basmati rice","Wheat","Maize (corn grain)"]},{"id":"vegetable-powders","name":"Vegetable Powders","units":["Metric tonnes","Kilograms"],"items":["Onion powder","Garlic powder","Ginger powder","Moringa powder","Beetroot powder"]},{"id":"fruit-powders","name":"Fruit Powders","units":["Metric tonnes","Kilograms"],"items":["Banana powder","Pineapple powder","Pomegranate powder","Guava powder"]},{"id":"jaggery","name":"Jaggery","units":["Metric tonnes","Kilograms"],"items":["Jaggery powder","Jaggery blocks","Jaggery cubes"]},{"id":"millet-flours","name":"Millet Flours","units":["Metric tonnes","Kilograms"],"items":["Ragi flour (finger millet)","Jowar flour (sorghum)","Bajra flour (pearl millet)"]},{"id":"spices","name":"Spices","units":["Metric tonnes","Kilograms"],"items":["Turmeric powder","Coriander powder","Black pepper — whole or ground"]},{"id":"textiles","name":"Textiles & Linen","units":["Metres","Kilograms","Pieces"],"items":["Terry towels","Bath towels","Bedsheets","Bed linen","Fabric sourcing"]}];
/* Client-side UX validation only. A future API must independently validate inputs. */
window.vertexEnquirySecurity = Object.freeze({
  isQuantity(value) {
    if (typeof value !== 'string' || value.length > 30 || !/^\d+(?:\.\d{1,3})?$/.test(value)) return false;
    const quantity=Number(value);
    return Number.isFinite(quantity) && quantity>0 && quantity<=1e9;
  },
  isEmail(value) {
    if(typeof value!=='string'||value.length>150||/[\r\n]/.test(value))return false;
    const parts=value.trim().split('@');
    return parts.length===2 && parts[0].length>0 && parts[1].includes('.') &&
      parts[1].split('.').every(part=>part.length>0) && !/\s/.test(value.trim());
  },
  isUnit(category,value) {
    const product=(window.vertexCatalog||[]).find(p=>p.id===category);
    return Boolean(product&&product.units.includes(value));
  },
  escapeHTML(value) {
    return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  }
});

(() => {
'use strict';
document.body.classList.add('enhanced');
const $=(s,root=document)=>root.querySelector(s), $$=(s,root=document)=>[...root.querySelectorAll(s)];
const catalog=window.vertexCatalog||[];
const known=catalog.map(p=>p.id);
const names=Object.fromEntries(catalog.map(p=>[p.id,p.name]));
const key='vertex-enquiry-v2',draftKey='vertex-draft-v2';
const escape=window.vertexEnquirySecurity.escapeHTML;
const security=window.vertexEnquirySecurity;
let storageAvailable=true;
function read(storage,name,fallback){try{return JSON.parse((storage.getItem(name)||'null').slice(0,25000))??fallback}catch{return fallback}}
function store(storage,name,value){try{storage.setItem(name,JSON.stringify(value));return true}catch{storageAvailable=false;return false}}
let selected=new Set();try{const stored=read(localStorage,key,[]);if(Array.isArray(stored))selected=new Set(stored.filter(id=>known.includes(id)))}catch{storageAvailable=false}
let toastTimer,undoAction=null;
function notify(message,undo){clearTimeout(toastTimer);const toast=$('#toast');$('#toast-message').textContent=message;undoAction=undo||null;$('#toast-undo').hidden=!undo;toast.hidden=false;toastTimer=setTimeout(()=>{toast.hidden=true;undoAction=null},9000)}
$('#toast-close').addEventListener('click',()=>{$('#toast').hidden=true;clearTimeout(toastTimer)});
$('#toast-undo').addEventListener('click',()=>{if(undoAction){const undo=undoAction;undoAction=null;undo();notify('Change undone.')}});
function persistSelection(){try{store(localStorage,key,[...selected])}catch{storageAvailable=false}updateSelection()}
function updateSelection(){
 $$('[data-enquiry-count]').forEach(el=>el.textContent=String(selected.size));
 $$('[data-add]').forEach(button=>{const added=selected.has(button.dataset.add);button.dataset.added=String(added);const path=button.querySelector('svg path');if(path){path.dataset.original=path.dataset.original||path.getAttribute('d');path.setAttribute('d',added?'m5 12 4 4L19 6':path.dataset.original);}const label=added?'Added to enquiry':button.classList.contains('add-button')?'Add to enquiry':`Add ${names[button.dataset.add].toLowerCase()} to enquiry`;const span=$('span',button);if(span)span.textContent=label;button.setAttribute('aria-label',added?`Added to enquiry: ${names[button.dataset.add]}`:button.classList.contains('add-button')?`Add to enquiry: ${names[button.dataset.add]}`:label)});
 const tray=$('#enquiry-tray');if(tray){tray.hidden=!selected.size||location.pathname==='/contact/'||location.pathname==='/account/';$('#tray-summary').textContent=[...selected].map(id=>names[id]).join(' · ');}
 const enquiryNav=$('.enquiry-nav');if(enquiryNav)enquiryNav.setAttribute('aria-label',`Enquiry ${selected.size} — review ${selected.size===1?'category':'categories'}`);
 $$('input[name="categories"]').forEach(c=>c.checked=selected.has(c.value));
 $$('[data-item]').forEach(item=>{const active=selected.has(item.dataset.item);item.hidden=!active;$$('input,select',item).forEach(field=>field.disabled=!active)});
 updateSummary();
}
function add(id){if(!known.includes(id))return;if(selected.has(id)){notify(`${names[id]} is already in your enquiry. Review the list when ready.`);return}selected.add(id);persistSelection();notify(`${names[id]} added to your enquiry.`,()=>{selected.delete(id);persistSelection()});invalidatePrepared()}
document.addEventListener('click',event=>{const button=event.target.closest('[data-add]');if(button)add(button.dataset.add)});
function updateSummary(){const list=$('#enquiry-summary');if(!list)return;list.innerHTML=selected.size?[...selected].map(id=>{const qty=$(`#qty-${id}`)?.value||'',unit=$(`#unit-${id}`)?.value||'';return `<li><img src="/assets/${id}.webp" alt="" width="60" height="55"><div><strong>${names[id]}</strong><span>${qty?escape(qty+' '+unit):'Quantity to be entered'}</span></div></li>`}).join(''):'<li><div><strong>No categories selected yet.</strong><span>Choose one or more categories in the form.</span></div></li>'}
// Navigation is visible by default. Collapsing it is a JavaScript enhancement.
const menu=$('#menu-toggle'),navigation=$('#navigation');
const mobile=matchMedia('(max-width: 720px)');
function setMenu(open,returnFocus=false){navigation.dataset.collapsed=String(mobile.matches&&!open);menu.setAttribute('aria-expanded',String(open));document.body.classList.toggle('menu-open',mobile.matches&&open);if(returnFocus)menu.focus()}
setMenu(false);menu.addEventListener('click',()=>setMenu(menu.getAttribute('aria-expanded')!=='true'));
mobile.addEventListener('change',()=>setMenu(false));
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&menu.getAttribute('aria-expanded')==='true')setMenu(false,true)});
document.addEventListener('click',event=>{if(mobile.matches&&menu.getAttribute('aria-expanded')==='true'&&!event.target.closest('.header'))setMenu(false)});
// Filter pages retain native anchors for navigation; query strings are optional UI state.
// Feedback for an actual same-tab navigation only. No interception or artificial delay.
const navProgress=$('#navigation-progress');let navigationTimer,progressTimeout;
const clearNavigationProgress=()=>{clearTimeout(navigationTimer);clearTimeout(progressTimeout);if(navProgress)navProgress.hidden=true};
document.addEventListener('click',event=>{const link=event.target.closest('a[href]');if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target==='_blank'||link.hasAttribute('download'))return;const url=new URL(link.href,location.href);if(url.origin!==location.origin||!/^https?:$/.test(url.protocol)||url.pathname===location.pathname&&url.search===location.search)return;clearNavigationProgress();navigationTimer=setTimeout(()=>{if(navProgress)navProgress.hidden=false},150);progressTimeout=setTimeout(clearNavigationProgress,10000)});
addEventListener('pagehide',clearNavigationProgress);addEventListener('pageshow',clearNavigationProgress);
const params=new URLSearchParams(location.search);
if($('#product-search')){
 let active=known.includes(params.get('category'))?params.get('category'):'all';let sector=params.get('sector');
 const search=$('#product-search'),cards=$$('.product-card[data-category]');search.value=(params.get('q')||'').slice(0,100);
 function filter(updateUrl=true){const term=search.value.trim().toLowerCase();let count=0;cards.forEach(card=>{const show=(active==='all'||card.dataset.category===active)&&(!sector||active!=='all'||sector!== 'agriculture'||card.dataset.sector==='agriculture')&&card.dataset.search.includes(term);card.hidden=!show;if(show)count++});$('#result-count').textContent=`${count} ${count===1?'category':'categories'}${term?' matching your search':''}`;$('#no-results').hidden=count!==0;$$('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===active)));if(updateUrl){const url=new URL(location.href);url.searchParams.delete('sector');if(active!=='all')url.searchParams.set('category',active);else url.searchParams.delete('category');if(term)url.searchParams.set('q',search.value.trim());else url.searchParams.delete('q');history.replaceState(null,'',url.pathname+url.search)}}
 function reset(){active='all';sector=null;search.value='';filter()}
 search.addEventListener('input',()=>{filter()});$$('[data-filter]').forEach(button=>button.addEventListener('click',()=>{active=button.dataset.filter;sector=null;filter()}));$('#reset-filters').addEventListener('click',reset);$('[data-reset]').addEventListener('click',reset);filter(false);
}
// WAI-ARIA tabs: roving focus, arrows, Home/End, Enter and Space; panels all exist in initial HTML.
const tabs=$$('[data-tab]');if(tabs.length){function activate(tab,focus=false){tabs.forEach(t=>{const active=t===tab;t.setAttribute('aria-selected',String(active));t.tabIndex=active?0:-1;const panel=$('#panel-'+t.dataset.tab);panel.hidden=!active;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',t.id)});if(focus)tab.focus()}tabs.forEach((tab,index)=>{tab.addEventListener('click',()=>activate(tab));tab.addEventListener('keydown',event=>{let next;if(event.key==='ArrowRight')next=(index+1)%tabs.length;if(event.key==='ArrowLeft')next=(index-1+tabs.length)%tabs.length;if(event.key==='Home')next=0;if(event.key==='End')next=tabs.length-1;if(next!==undefined){event.preventDefault();activate(tabs[next],true)}})});activate(tabs[0])}
const form=$('#quote-form');let draft={},lastPrepared='',attempted=false;
function invalidatePrepared(){if($('#prepared-enquiry')){$('#prepared-enquiry').hidden=true;$('#send-whatsapp').removeAttribute('href');lastPrepared=''}}
function saveDraft(){if(!form)return;const data={};$$('input,select,textarea',form).forEach(field=>{if(field.name&&field.name!=='categories'&&field.name!=='consent')data[field.name]=field.value});try{store(sessionStorage,draftKey,data)}catch{storageAvailable=false}$('#draft-status').textContent=storageAvailable?'Draft saved in this browser tab.':'Draft cannot be saved in this browser. Keep this page open.'}
function validate(focus=false){const errors=[];$$('[aria-invalid]',form).forEach(el=>el.removeAttribute('aria-invalid'));$$('.field-error',form).forEach(el=>el.textContent='');
 function error(field,message,errorId){
  if(!field)return;
  field.setAttribute('aria-invalid','true');
  errors.push({id:field.id,message});
  let node=$('#'+errorId);
  if(!node){node=document.createElement('span');node.className='field-error';node.id=errorId;field.insertAdjacentElement('afterend',node);}
  node.textContent=message;
  const ids=new Set((field.getAttribute('aria-describedby')||'').split(' ').filter(Boolean));ids.add(errorId);field.setAttribute('aria-describedby',[...ids].join(' '));
 }
 const rules=[['name','Enter your full name.'],['company','Enter your company name.'],['country','Enter the destination country.']];rules.forEach(([id,msg])=>{if(!$('#'+id).value.trim())error($('#'+id),msg,'error-'+id)});
 const email=$('#email');if(!email.value.trim())error(email,'Enter your business email.','error-email');else if(!email.validity.valid||!security.isEmail(email.value))error(email,'Enter an email such as name@company.com.','error-email');
 if(!selected.size)error($('input[name="categories"]'),'Choose at least one product category.','error-categories');
 selected.forEach(id=>{const field=$('#qty-'+id);if(!security.isQuantity(field.value))error(field,`Enter the ${names[id].toLowerCase()} quantity: greater than 0, no more than 1,000,000,000, and up to three decimal places.`,'error-qty-'+id)});
 if(!$('#consent').checked)error($('#consent'),'Confirm that you agree to share these details with Vertex Global.','error-consent');
 $$('input[maxlength],textarea[maxlength]',form).forEach(field=>{if(field.value.length>field.maxLength)error(field,`Use no more than ${field.maxLength} characters.`, 'error-limit-'+field.id)});
 selected.forEach(id=>{const unit=$('#unit-'+id);if(!security.isUnit(id,unit.value))error(unit,'Choose a listed unit.','error-unit-'+id)});
 const summary=$('#error-summary');summary.hidden=!errors.length;summary.innerHTML=errors.length?`<h2>Please check ${errors.length===1?'this detail':'these '+errors.length+' details'}.</h2><ul>${errors.map(({id,message})=>`<li><a href="#${id}">${escape(message)}</a></li>`).join('')}</ul>`:'';
 if(errors.length&&focus)summary.focus();return errors.length===0;
}
if(form){
 form.noValidate=true;
 try{const saved=read(sessionStorage,draftKey,{});if(saved&&typeof saved==='object'&&!Array.isArray(saved))draft=saved}catch{storageAvailable=false}
 $$('input,select,textarea',form).forEach(field=>{if(field.name&&field.name!=='categories'&&field.name!=='consent'&&typeof draft[field.name]==='string')field.value=draft[field.name].slice(0,field.maxLength>0?field.maxLength:2000)});
 const requested=params.get('product');if(known.includes(requested)){selected.add(requested);const item=params.get('item');if(catalog.find(p=>p.id===requested)?.items.includes(item)){const field=$('#spec-'+requested);field.value=item;}persistSelection();saveDraft()}
 $$('input[name="categories"]').forEach(box=>box.addEventListener('change',()=>{const previous=new Set(selected);box.checked?selected.add(box.value):selected.delete(box.value);persistSelection();saveDraft();invalidatePrepared();if(!box.checked)notify(`${names[box.value]} removed.`,()=>{selected=previous;persistSelection()});if(attempted)validate()}));
 $$('[data-remove]').forEach(button=>button.addEventListener('click',()=>{const previous=new Set(selected),id=button.dataset.remove;selected.delete(id);persistSelection();saveDraft();invalidatePrepared();$(`input[name="categories"][value="${id}"]`).focus();notify(`${names[id]} removed.`,()=>{selected=previous;persistSelection()});if(attempted)validate()}));
 form.addEventListener('input',()=>{saveDraft();updateSummary();invalidatePrepared();if(attempted)validate()});form.addEventListener('change',()=>{saveDraft();updateSummary();invalidatePrepared();if(attempted)validate()});
 form.addEventListener('submit',event=>{event.preventDefault();attempted=true;if(!validate(true))return;const value=id=>$('#'+id).value.trim();const items=[...selected].map(id=>`${names[id]}\nQuantity: ${value('qty-'+id)} ${value('unit-'+id)}\nSpecification: ${value('spec-'+id)||'To be discussed'}\nPackaging: ${value('pack-'+id)||'To be discussed'}`);
 lastPrepared=`Hello Vertex Global,\nI would like to discuss a trade requirement.\n\nName: ${value('name')}\nCompany: ${value('company')}\nBusiness email: ${value('email')}\nDestination country: ${value('country')}\n\n${items.join('\n\n')}\n\nPort / delivery place: ${value('destination')||'To be discussed'}\nRequired timeline: ${value('timeline')||'To be discussed'}\nAdditional requirements: ${value('message')||'To be discussed'}`;
 $('#prepared-message').textContent=lastPrepared;const send=$('#send-whatsapp');const encoded=encodeURIComponent(lastPrepared);if(encoded.length<12000){send.hidden=false;send.href='https://wa.me/919529182309?text='+encoded;$('#message-status').textContent='The website has not sent this enquiry. WhatsApp opens for your review.'}else{send.hidden=true;send.removeAttribute('href');$('#message-status').textContent='This enquiry is too long for a reliable WhatsApp link. Copy the message, open WhatsApp using the contact link and paste it there.'}$('#prepared-enquiry').hidden=false;$('#prepared-title').focus();$('#prepared-enquiry').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});saveDraft();
 });
 $('#copy-message').addEventListener('click',async()=>{if(!lastPrepared)return;try{await navigator.clipboard.writeText(lastPrepared);$('#message-status').textContent='Message copied. You can paste it into your preferred communication app.'}catch{$('#message-status').textContent='Automatic copy is unavailable. Select and copy the message above.';const selection=window.getSelection(),range=document.createRange();range.selectNodeContents($('#prepared-message'));selection.removeAllRanges();selection.addRange(range)}});
 $('#edit-enquiry').addEventListener('click',()=>{invalidatePrepared();$('#name').focus();form.scrollIntoView({behavior:'instant',block:'start'})});
 window.addEventListener('vertex:enquiry-submitted',()=>{
  selected.clear();try{localStorage.removeItem(key)}catch{}try{sessionStorage.removeItem(draftKey)}catch{}
  form.reset();attempted=false;invalidatePrepared();updateSelection();
  $('#draft-status').textContent='Enquiry submitted. Draft cleared.';
 });
 const confirmation=$('#confirm-clear');$('#clear-draft').addEventListener('click',()=>confirmation.showModal());$('#cancel-clear').addEventListener('click',()=>confirmation.close());$('#confirm-clear-button').addEventListener('click',()=>{selected.clear();try{localStorage.removeItem(key);sessionStorage.removeItem(draftKey)}catch{}form.reset();attempted=false;$('#error-summary').hidden=true;$$('.field-error',form).forEach(el=>el.textContent='');$$('[aria-invalid]',form).forEach(el=>el.removeAttribute('aria-invalid'));invalidatePrepared();updateSelection();$('#draft-status').textContent='Draft cleared. Start a new enquiry whenever you are ready.';confirmation.close();$('#name').focus();notify('Your enquiry draft was cleared.')});
}
updateSelection();
$$('[data-enhancement]').forEach(el=>el.hidden=false);
// Hero is visible from the first paint; no opacity or transform entrance animation.
})();

/* Explicit server submission; preparing a WhatsApp message still sends nothing. */
(() => {
 const form=document.querySelector('#quote-form');
 const receipt=document.querySelector('#receipt-status');
 if(receipt){fetch('/api/enquiries/receipt',{credentials:'same-origin'}).then(async response=>{const data=await response.json();receipt.textContent=response.ok?`Your enquiry has been received. Reference: ${data.reference}. Vertex Global will review your requirements. Email notifications are queued separately; this receipt does not confirm email delivery.`:'No recent submission was found in this browser. If you sent a WhatsApp message, check WhatsApp for its status.';}).catch(()=>receipt.textContent='Confirmation is temporarily unavailable. Please contact Vertex Global if you need help.');}
 if(!form)return;
 const button=document.querySelector('#submit-enquiry'),status=document.querySelector('#submission-status');
 let csrf='',requestId=crypto.randomUUID(),sending=false;
 const tokenReady=fetch('/api/enquiries/token',{credentials:'same-origin'}).then(async response=>{if(!response.ok)throw new Error();csrf=(await response.json()).token;}).catch(()=>{status.textContent='Online submission is unavailable. You can still prepare and send the enquiry through WhatsApp.';});
 form.addEventListener('input',()=>requestId=crypto.randomUUID());
 button.addEventListener('click',async()=>{
 if(sending)return;
 sending=true;button.disabled=true;
 await tokenReady;if(!csrf){status.textContent='Online submission is unavailable. Please use WhatsApp or call us.';sending=false;button.disabled=false;return;}
 const value=id=>document.getElementById(id).value.trim();
 const items=[...form.querySelectorAll('input[name="categories"]:checked')].map(input=>{const id=input.value;return {id,quantity:value('qty-'+id),unit:value('unit-'+id),specification:value('spec-'+id),packaging:value('pack-'+id)};});
 const payload={name:value('name'),company:value('company'),email:value('email'),country:value('country'),destination:value('destination'),timeline:value('timeline'),message:value('message'),items,consent:document.getElementById('consent').checked,website:value('company-website'),idempotency:requestId};
 let accepted=false;button.textContent='Submitting enquiry…';status.textContent='Saving your enquiry. Please keep this page open.';
 try{const response=await fetch('/api/enquiries',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(payload)});const data=await response.json();if(!response.ok)throw new Error(data.error||'Unable to submit the enquiry.');accepted=true;window.dispatchEvent(new Event('vertex:enquiry-submitted'));location.assign('/thank-you/');}catch(error){status.textContent=error.message+' Your form details remain available.';}finally{if(!accepted){sending=false;button.disabled=false;button.textContent='Send enquiry to our sales team';}}
 });
})();
