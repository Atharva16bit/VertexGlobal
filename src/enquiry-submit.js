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
