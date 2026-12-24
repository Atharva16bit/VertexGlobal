(() => {
'use strict';
const $=id=>document.getElementById(id),form=$('invite-form'),status=$('invite-status');
let csrf='';
async function api(path,body){
 const response=await fetch('/api/invite/'+path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(body)});
 const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to continue.');return result;
}
const token=location.hash.slice(1);
history.replaceState(null,'',location.pathname);
if(!token){status.textContent='Open the private invitation link shared by your administrator.';return;}
api('begin',{token}).then(data=>{csrf=data.csrf;$('invite-account').textContent=data.email+' · '+data.role;$('invite-secret').textContent=data.secret;form.hidden=false;status.textContent='Complete your setup before the session expires in 10 minutes.';}).catch(e=>status.textContent=e.message);
form.addEventListener('submit',async event=>{
 event.preventDefault();
 if(form.elements.password.value!==form.elements.confirm.value){status.textContent='Passwords do not match.';return;}
 const button=form.querySelector('button');button.disabled=true;
 try{await api('confirm',{password:form.elements.password.value,code:form.elements.code.value});form.reset();$('invite-secret').textContent='';form.hidden=true;status.textContent='Account created. Wait for the next authenticator code and sign in.';}catch(e){status.textContent=e.message;}finally{button.disabled=false;}
});
})();
