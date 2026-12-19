'use strict';
const $=s=>document.querySelector(s);
let csrf='';
async function api(route,data){
 const response=await fetch(route,{method:data?'POST':'GET',credentials:'same-origin',headers:data?{'Content-Type':'application/json','X-CSRF-Token':csrf}:{},body:data?JSON.stringify(data):undefined});
 const value=await response.json();if(!response.ok)throw new Error(value.error||'Setup unavailable.');return value;
}
async function submit(form,action){const button=form.querySelector('button');button.disabled=true;$('#setup-error').textContent='';try{await action();}catch(error){$('#setup-error').textContent=error.message;}finally{button.disabled=false;}}
$('#begin').addEventListener('submit',event=>{event.preventDefault();submit(event.currentTarget,async()=>{
 const form=event.currentTarget;const result=await api('/api/setup/begin',{setupToken:form.elements.setupToken.value,email:form.elements.email.value});
 form.reset();csrf=result.csrf;$('#account').textContent=result.account;$('#secret').textContent=result.secret;$('#begin').hidden=true;$('#enrol').hidden=false;$('#setup-status').textContent='Step 2 of 2: verify your authenticator and choose a password.';$('#confirm input').focus();
});});
$('#confirm').addEventListener('submit',event=>{event.preventDefault();submit(event.currentTarget,async()=>{
 const form=event.currentTarget;
 if(form.elements.password.value!==form.elements.confirmPassword.value)throw new Error('Passwords do not match.');
 const result=await api('/api/setup/confirm',{password:form.elements.password.value,code:form.elements.code.value});
 form.reset();csrf='';$('#secret').textContent='';$('#enrol').hidden=true;$('#setup-status').textContent=result.message;
});});
api('/api/setup/status').then(result=>{if(!result.durable)throw new Error('Persistent database is not configured. Configure Supabase before hosted setup.');$('#begin').hidden=false;$('#setup-status').textContent='Step 1 of 2: enter the one-time setup token and owner email.';}).catch(error=>{$('#setup-status').textContent=error.message;});
