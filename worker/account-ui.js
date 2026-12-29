// The account forms, shared by Settings and the guide's own account page.
(()=>{
/* ACCOUNT_PROOF */
const at=id=>document.getElementById(id);
if(!at('acNameForm'))return;
let account={};
async function call(path,body){const r=await fetch(path,{method:body?'POST':'GET',cache:'no-store',...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const out=await r.json().catch(()=>({}));if(!r.ok)throw Error(out.error||'İşlem tamamlanamadı.');return out;}
async function act(button,work,message){button.disabled=true;at('acError').textContent='';at('acStatus').textContent='';try{await work();at('acStatus').textContent=message||'';}catch(e){at('acError').textContent=e.message;}finally{button.disabled=false;}}
const roles={owner:'Yönetici',operator:'Operasyon',guide:'Rehber'};
async function load(){
  account=await call('/api/account');const name=account.displayName||account.email;
  at('acName').textContent=name;at('acLetter').textContent=name.slice(0,1).toLocaleUpperCase('tr-TR');
  at('acMail').textContent=account.email+' · '+(roles[account.role]||'');
  at('acNameForm').elements.name.value=account.displayName;at('acPassForm').elements.email.value=account.email;
}
at('acNameForm').onsubmit=e=>{e.preventDefault();act(e.submitter,async()=>{await call('/hesap/ad',{name:e.target.elements.name.value});await load();},'Adın kaydedildi.');};
at('acPassForm').onsubmit=e=>{e.preventDefault();const f=e.target.elements;act(e.submitter,async()=>{
  if(f.next.value!==f.again.value)throw Error('İki yeni şifre aynı değil.');
  await call('/hesap/sifre',{current:await rotaProof(account.email,f.current.value),proof:await rotaProof(account.email,f.next.value)});e.target.reset();f.email.value=account.email;
},'Şifren değişti. Diğer cihazlardaki oturumların kapandı.');};
at('acSignOut').onclick=e=>act(e.target,async()=>{await fetch('/hesap/cikis',{method:'POST'});location.replace('/giris');});
at('acSignOutAll').onclick=e=>act(e.target,async()=>{await call('/hesap/oturumlari-kapat',{});location.replace('/giris');});
load().catch(e=>{at('acError').textContent=e.message;});
})();
