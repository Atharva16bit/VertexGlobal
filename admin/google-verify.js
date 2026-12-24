(() => {
'use strict';
const form=document.getElementById('verify-form'),status=document.getElementById('verify-status');let csrf='';
async function api(body){const res=await fetch('/api/account/google/mfa',{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},...(body?{body:JSON.stringify(body)}:{})});const data=await res.json();if(!res.ok)throw Error(data.error||'Unable to verify.');return data;}
api().then(data=>{csrf=data.csrf;form.hidden=false;}).catch(e=>status.textContent=e.message);
form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('button');button.disabled=true;try{await api({code:form.elements.code.value});location.assign('/admin/');}catch(e){status.textContent=e.message;}finally{button.disabled=false;}});
})();
