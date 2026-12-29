// Sign-in and invitation pages. They stand alone: nothing of an agency is loaded before sign-in.
const style=`*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:24px 16px;font-family:var(--font);font-size:var(--fs-base);color:var(--text-1);background:var(--bg-page) var(--manzara) center top/cover no-repeat fixed}
main{width:min(100%,400px);padding:28px;border:1px solid var(--border-strong);border-radius:var(--r-xl);background:var(--bg-card);box-shadow:0 20px 60px rgb(0 0 0/.25)}
.brand{display:flex;align-items:center;gap:12px;margin-bottom:22px;font-weight:700}.brand i{display:grid;place-items:center;width:36px;height:46px;background:var(--logo) center/contain no-repeat}.brand b{display:block;font-size:var(--fs-2xl);font-weight:800;letter-spacing:-.02em;line-height:1}.brand small{display:block;color:var(--text-2);font-weight:500}
h1{margin:0 0 6px;font-size:1.6rem;line-height:1.2}p{margin:0 0 18px;color:var(--text-2);line-height:1.5}label{display:block;margin:0 0 14px;font-weight:600}
input{display:block;width:100%;min-height:44px;margin-top:6px;padding:8px 12px;border:1px solid var(--border-strong);border-radius:var(--r-md);background:var(--bg-card-soft);color:var(--text-1);font:inherit;font-size:16px}
input:focus-visible,button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}input[readonly]{color:var(--text-2)}
button{width:100%;min-height:46px;border:0;border-radius:var(--r-md);background:var(--accent-solid);color:#fff;font:inherit;font-weight:700;cursor:pointer}button:disabled{opacity:.6;cursor:wait}
.roles{display:grid;gap:10px}#error{margin:12px 0 0;color:var(--red);font-weight:600}#error:empty{display:none}.lang{display:flex;justify-content:center;gap:8px;margin:18px 0 0}.lang button{width:auto;min-height:40px;padding:0 12px;background:none;color:var(--text-2);font-weight:600}html[lang=en] .lang [lang=en],html[lang=tr] .lang [lang=tr]{color:var(--text-1);text-decoration:underline;text-underline-offset:4px}.hint{margin:18px 0 0;font-size:.875rem}[hidden]{display:none!important}`;
// Same calculation on every device: the address is the salt, so no request reveals whether it exists.
export const proofScript=`async function rotaProof(email,password){
  const text=new TextEncoder(),salt=await crypto.subtle.digest('SHA-256',text.encode('rota:'+email.trim().toLowerCase()));
  const key=await crypto.subtle.importKey('raw',text.encode(password.normalize('NFKC')),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},key,256);
  return Array.from(new Uint8Array(bits),x=>x.toString(16).padStart(2,'0')).join('');
}`;
// Browsers drop tabs and line breaks inside an address, so the target is resolved first and must stay on this site.
export const backScript=`function rotaBack(value,here){
  try{const to=new URL(value||'/',here);return to.origin===new URL(here).origin?to.pathname+to.search+to.hash:'/'}catch{return '/'}
}`;
// The demo opens in English; an agency's own address opens in Turkish. A visitor's choice is kept in the browser.
const languageStart=demo=>`<script>(()=>{const key='rota-device-prefs-v1',read=()=>{try{return JSON.parse(localStorage.getItem(key)||'{}')}catch{return {}}};const now=read().interfaceLanguage||'${demo?'en':'tr'}';
window.rotaChoose=l=>{try{localStorage.setItem(key,JSON.stringify({theme:localStorage.getItem('rota-reference-theme')||undefined,...read(),interfaceLanguage:l}))}catch{}location.reload()};
if(now==='en')document.write('<script src="/assets/english.js"><\\/script>')})()</script>`;
const page=(title,body,script,demo=false)=>`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · Rota</title>${languageStart(demo)}<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 120 120%22%3E%3Cdefs%3E%3ClinearGradient id=%22bg%22 x1=%220%22 y1=%220%22 x2=%221%22 y2=%221%22%3E%3Cstop offset=%220%22 stop-color=%22%237d3a63%22/%3E%3Cstop offset=%221%22 stop-color=%22%23ee7d5b%22/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width=%22120%22 height=%22120%22 fill=%22url%28%23bg%29%22/%3E%3Cg transform=%22translate%281 4%29 scale%281.18%29%22%3E%3Cdefs%3E%3ClinearGradient id=%22gt%22 x1=%220%22 y1=%220%22 x2=%221%22 y2=%221%22%3E%3Cstop offset=%220%22 stop-color=%22%23ffffff%22/%3E%3Cstop offset=%221%22 stop-color=%22%23fff1ea%22/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath fill=%22url%28%23gt%29%22 d=%22M50 86S22 60 22 40a28 28 0 0 1 56 0c0 20-28 46-28 46Z%22/%3E%3Cpath fill=%22none%22 stroke=%22%237d3a63%22 stroke-width=%226%22 stroke-linecap=%22round%22 d=%22M39 53C39 38 61 46 61 31%22/%3E%3Ccircle cx=%2239%22 cy=%2253%22 r=%225.4%22 fill=%22%237d3a63%22/%3E%3Ccircle cx=%2261%22 cy=%2231%22 r=%226.1%22 fill=%22%23e0a030%22/%3E%3C/g%3E%3C/svg%3E"><link rel="stylesheet" href="/assets/tokens.css"><style>${style}</style>
<script>try{const t=localStorage.getItem('rota-reference-theme');document.documentElement.dataset.theme=t==='dark'||t==='light'?t:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}catch{}</script></head><body><main><div class="brand"><i aria-hidden="true"></i><span><b>rota</b><small>Operasyon Kokpiti</small></span></div>${body}<p class="lang" translate="no"><button type="button" onclick="rotaChoose('en')" lang="en">English</button><button type="button" onclick="rotaChoose('tr')" lang="tr">Türkçe</button></p></main><script>
${proofScript}
const $=id=>document.getElementById(id);
async function send(path,body){
  const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const out=await r.json().catch(()=>({}));if(!r.ok)throw Error(out.error||'İşlem tamamlanamadı. Tekrar dene.');return out;
}
async function busy(button,text,work){
  const old=button.textContent;button.disabled=true;button.textContent=text;$('error').textContent='';
  try{await work()}catch(e){$('error').textContent=e.message;button.disabled=false;button.textContent=old}
}
${script}</script></body></html>`;
export const signInPage=page('Giriş yap',`<h1>Giriş yap</h1><p>Acentenin çalışma alanına kendi hesabınla gir.</p>
<form id="form"><label>E-posta<input name="email" type="email" autocomplete="username" maxlength="254" required autofocus></label><label>Şifre<input name="password" type="password" autocomplete="current-password" maxlength="200" required></label><button>Giriş yap</button><p id="error" role="alert"></p></form>
<p class="hint">Hesabın yoksa veya şifreni unuttuysan acentenin yöneticisinden bağlantı iste.</p>`,`${backScript}
$('form').onsubmit=e=>{e.preventDefault();const f=e.target.elements;busy(e.submitter||e.target.querySelector('button'),'Giriş yapılıyor…',async()=>{
  await send('/hesap/giris',{email:f.email.value,proof:await rotaProof(f.email.value,f.password.value)});
  location.replace(rotaBack(new URLSearchParams(location.search).get('devam'),location.origin));
})};`);
export const invitePage=page('Hesabını aç',`<h1 id="title">Hesabını aç</h1><p id="lead" role="status">Bağlantı kontrol ediliyor…</p>
<form id="form" hidden><label>E-posta<input name="email" type="email" autocomplete="username" readonly></label><label>Ad soyad<input name="name" autocomplete="name" maxlength="120" required></label><label>Şifre (en az 10 karakter)<input name="password" type="password" autocomplete="new-password" minlength="10" maxlength="200" required></label><label>Şifre tekrar<input name="again" type="password" autocomplete="new-password" maxlength="200" required></label><button>Kaydet ve gir</button></form><p id="error" role="alert"></p>`,`
// The key is after # in the address, so it never reaches a server log.
const token=location.hash.slice(1),f=$('form').elements;
send('/hesap/davet-bilgi',{token}).then(d=>{
  if(d.name){$('title').textContent='Yeni şifre belirle';f.name.value=d.name}
  $('lead').textContent=d.agency+' çalışma alanı için bilgilerini gir.';f.email.value=d.email;$('form').hidden=false;(d.name?f.password:f.name).focus();
}).catch(e=>{$('lead').textContent=e.message});
$('form').onsubmit=e=>{e.preventDefault();
  if(f.password.value!==f.again.value){$('error').textContent='İki şifre aynı değil.';return}
  busy(e.submitter||e.target.querySelector('button'),'Kaydediliyor…',async()=>{
    await send('/hesap/davet-kabul',{token,name:f.name.value,proof:await rotaProof(f.email.value,f.password.value)});
    history.replaceState(null,'','/davet');location.replace('/');
  });
};`);
export const demoPage=(message='')=>page('Demo',`<h1>Rota'yı dene</h1><p>Kayıt olmadan gir ve istediğin kaydı değiştir. Sana özel bir deneme kopyası açılır; başkaları görmez ve 24 saat sonra silinir.</p>
<form class="roles" method="post" action="/demo/gir"><button name="rol" value="yonetici">Yönetici olarak gir</button><button name="rol" value="operasyon">Operasyon olarak gir</button><button name="rol" value="rehber">Rehber olarak gir</button><p id="error" role="alert">${message}</p></form>
<p class="hint">Bütün kayıtlar kurgusaldır. Gerçek kişi veya müşteri bilgisi girme.</p>`,'',true);
export const closedPage=page('Erişim kapalı',`<h1>Erişimin kapalı</h1><p>Hesabın bu acentenin ekip listesinde değil. Acentenin yöneticisiyle görüş.</p><form method="post" action="/hesap/cikis"><button>Çıkış yap</button></form><p id="error" role="alert"></p>`,'');
