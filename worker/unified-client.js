function rotaDateText(value){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value||'');return m?m[3]+'.'+m[2]+'.'+m[1]:value||'';}
function linkReviewText(changes){
 const row=(c,text)=>[c.group,c.flight,rotaDateText(c.date),({from:'Nereden',to:'Nereye',greeter:'Karşılayan'})[c.field],text].filter(Boolean).join(' · ');
 const linked=changes.filter(c=>!c.manual).map(c=>row(c,c.old+' → '+c.value)),manual=changes.filter(c=>c.manual).map(c=>row(c,c.old));
 return [...linked,...(manual.length?[(linked.length?'\n':'')+'Bu otel artık planda yok. Aşağıdaki uçuşlar değiştirilmeyecek; kayıttan sonra elle kontrol edin:',...manual]:[])].join('\n');
}
function askLinkedFlightChanges(changes){return new Promise(resolve=>{
 const dialog=document.createElement('dialog'),heading=document.createElement('h2'),list=document.createElement('p'),buttons=document.createElement('div');
 heading.textContent='Bağlı uçuşlar';list.textContent=linkReviewText(changes);list.style.whiteSpace='pre-wrap';list.style.overflowWrap='anywhere';
 dialog.style.maxWidth='min(680px, 94vw)';dialog.style.maxHeight='90dvh';dialog.style.overflow='auto';buttons.style.display='flex';buttons.style.flexWrap='wrap';buttons.style.gap='var(--sp-2)';dialog.style.background='var(--bg-card)';dialog.style.color='var(--text-1)';
 const choices=changes.every(c=>c.manual)?[['keep','Anladım, kaydet'],[null,'Vazgeç']]:[['update','Bunları da güncelle'],['keep','Olduğu gibi bırak']];
 for(const [value,text] of choices){const b=document.createElement('button');b.type='button';b.className=value===choices[0][0]?'btn primary':'btn';b.textContent=text;b.onclick=()=>{dialog.close();dialog.remove();resolve(value);};buttons.append(b);}
 dialog.addEventListener('cancel',e=>{e.preventDefault();dialog.close();dialog.remove();resolve(null);});dialog.append(heading,list,buttons);document.body.append(dialog);dialog.showModal();
});}
function rotaTurkishValidation(root){
 root.addEventListener('invalid',e=>{const x=e.target,v=x.validity;if(!v||!x.setCustomValidity||v.customError)return;
  x.setCustomValidity(v.valueMissing?'Bu alanı doldurun.':v.typeMismatch?'Geçerli bir değer girin.':v.rangeUnderflow?'Değer en az '+x.min+' olmalı.':v.rangeOverflow?'Değer en fazla '+x.max+' olmalı.':v.tooLong?'Girilen değer çok uzun.':v.tooShort?'Girilen değer çok kısa.':'Geçerli bir değer girin.');x.dataset.rotaValidation='1';
 },true);
 for(const event of ['input','change'])root.addEventListener(event,e=>{const x=e.target;if(x.dataset?.rotaValidation){x.setCustomValidity('');delete x.dataset.rotaValidation;}},true);
 root.addEventListener('reset',e=>{for(const x of e.target.elements||[])if(x.dataset?.rotaValidation){x.setCustomValidity('');delete x.dataset.rotaValidation;}},true);
}
rotaTurkishValidation(document);
(()=>{
 const original=window.fetch.bind(window);window.fetch=async(...args)=>{
  const response=await original(...args);
  if(response.headers.get('X-Rota-Storage-Warning')==='1'&&document.body&&!document.getElementById('rotaStorageWarning')){
   const warning=document.createElement('p');warning.id='rotaStorageWarning';warning.className='rota-storage-warning';warning.setAttribute('role','status');
   warning.textContent='Depolama uyarısı: Bir kayıt 1,5 MB sınırına yaklaştı. Yedek ve depo boyutunu kontrol edin.';
   document.body.prepend(warning);
  }return response;
 };
})();
(()=>{
 const root=document.documentElement,reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const noMotion=()=>reduce.matches||globalThis.rotaPrefs?.get('motion')==='off';
 let themeMotion,navMotion,navDestination,navActive;
 // A single indicator preserves its position while the selected page changes.
 function indicatorBox(element,nav){
   const rect=element.getBoundingClientRect(),parent=nav.getBoundingClientRect();
   return {x:rect.left-parent.left-nav.clientLeft+nav.scrollLeft,
     y:rect.top-parent.top-nav.clientTop+nav.scrollTop,w:rect.width,h:rect.height};
 }
 function indicatorFrame(box){
   return {left:box.x+'px',top:box.y+'px',width:box.w+'px',height:box.h+'px'};
 }
 function sameBox(a,b){
   return a&&['x','y','w','h'].every(key=>Math.abs(a[key]-b[key])<.5);
 }
 function syncIndicator(animate=false){
   const nav=navActive?.closest('.nav-island'),slider=nav?.querySelector('.rota-nav-slider');
   if(!slider)return;
   const to=indicatorBox(navActive,nav);
   if(!to.w||!to.h)return;
   if(sameBox(navDestination,to)&&nav.classList.contains('rota-slider-ready'))return;
   const ready=nav.classList.contains('rota-slider-ready');
   const from=ready?indicatorBox(slider,nav):to;
   navMotion?.cancel();navMotion=null;
   navDestination=to;
   Object.assign(slider.style,indicatorFrame(to));
   nav.classList.add('rota-slider-ready');
   if(!ready||!animate||noMotion()||typeof slider.animate!=='function'||sameBox(from,to))return;
   let frames;
   if(Math.abs(from.y-to.y)<Math.max(from.h,to.h)*.55){
     // The leading edge reaches the new tab first; the trailing edge catches up.
     // This creates the elastic, expanding capsule rather than a crossfade.
     const x=Math.min(from.x,to.x),end=Math.max(from.x+from.w,to.x+to.w);
     const bridge={x,y:to.y,w:end-x,h:to.h};
     frames=[
       {...indicatorFrame(from),offset:0,easing:'cubic-bezier(.22,.72,.25,1)'},
       {...indicatorFrame(bridge),offset:.43,easing:'cubic-bezier(.34,.9,.2,1)'},
       {...indicatorFrame(to),offset:1}
     ];
   }else{
     frames=[indicatorFrame(from),indicatorFrame(to)];
   }
   const current=slider.animate(frames,{duration:340,easing:frames.length===2?'cubic-bezier(.22,.8,.2,1)':'linear'});
   navMotion=current;
   current.finished.catch(()=>{}).finally(()=>{if(navMotion===current)navMotion=null});
 }
 root.classList.add('rota-unified');
 const scheme=matchMedia('(prefers-color-scheme: dark)');
 const get=()=>{const pref=globalThis.rotaPrefs?.get('theme');return pref==='system'?(scheme.matches?'dark':'light'):pref||'dark';};
 const applyTheme=theme=>{root.dataset.theme=theme;const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=theme==='dark'?'#0f1012':'#fbf4ef';};
 applyTheme(get());
 function refreshAppearance(){
   applyTheme(get());
   const b=document.querySelector('[data-rota-theme]');
   if(b){const dark=root.dataset.theme==='dark';b.textContent=dark?'☀\uFE0E':'☾\uFE0E';b.setAttribute('aria-label',dark?'Açık tema':'Koyu tema');}
   if(noMotion()){navMotion?.cancel();navMotion=null;}
 }
 scheme.addEventListener?.('change',refreshAppearance);
 window.addEventListener('rota:preferences',refreshAppearance);
 function reflect(target){
   const header=document.querySelector('.rota-shell-header');if(!header)return;
   const announced=document.querySelector('main[data-rota-active]')?.dataset.rotaActive;
   const active=announced||(location.pathname==='/operasyon'||location.pathname==='/' ? (rotaDashboardTabs[location.hash]||'home') : location.pathname==='/gruplar' ? new URLSearchParams(location.search).get('view')==='monthly'?'monthly':'groups' : header.dataset.rotaBase);
   const links=[...header.querySelectorAll('[data-rota-tab]')];
   const mainActive=typeof target==='string'?target:['confirmations','handover'].includes(active)?'transfers':active==='monthly'?'groups':links.some(link=>link.dataset.rotaTab===active)?active:active==='guide'?'guide':'settings';
   for(const link of links){
     const current=link.dataset.rotaTab===mainActive;
     if(current)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
     if(link.classList.contains('nav-pill'))link.classList.toggle('active',current);
   }
   navActive=links.find(link=>link.dataset.rotaTab===mainActive&&link.classList.contains('nav-pill'));
   syncIndicator(true);
   showActive();
 }
 // On phones the menu is one sideways row: keep the open screen in view and fade the side that hides more.
 function navEdges(nav){
   const rest=nav.scrollWidth-nav.clientWidth-nav.scrollLeft,start=nav.scrollLeft>4,end=rest>4;
   if(start||end)nav.dataset.more=start&&end?'both':start?'start':'end';else delete nav.dataset.more;
 }
 function showActive(){
   const nav=navActive?.closest('.nav-island');if(!nav)return;
   if(nav.scrollWidth>nav.clientWidth+1)nav.scrollTo({left:navActive.offsetLeft-(nav.clientWidth-navActive.offsetWidth)/2,behavior:nav.dataset.more&&!noMotion()?'smooth':'auto'});
   navEdges(nav);
 }
 document.addEventListener('DOMContentLoaded',()=>{
   reflect();
   const header=document.querySelector('.rota-shell-header');if(!header)return;
   const button=header.querySelector('[data-rota-theme]');
   const paint=()=>{const dark=root.dataset.theme==='dark';button.textContent=dark?'☀\uFE0E':'☾\uFE0E';button.setAttribute('aria-label',dark?'Açık tema':'Koyu tema');};
   paint();
   fetch('/api/account',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(account=>{
     const profile=header.querySelector('.rota-profile');
     const first=String(account?.displayName||'').trim().split(/\s+/)[0];
     if(!profile||!first||first.includes('@'))return;
     profile.querySelector('i').textContent=first[0].toLocaleUpperCase('tr-TR');
     profile.querySelector('span').textContent=first;
     profile.hidden=false;
   }).catch(()=>{});
   const nav=header.querySelector('.nav-island');
   // Over the home picture the bar is clear; once the page has moved it gets the page colour.
   const stuck=()=>header.toggleAttribute('data-stuck',window.scrollY>160);
   window.addEventListener('scroll',stuck,{passive:true});stuck();
   nav?.addEventListener('scroll',()=>navEdges(nav),{passive:true});
   if(nav&&typeof ResizeObserver==='function'){
     const observer=new ResizeObserver(()=>{syncIndicator();navEdges(nav);});
     observer.observe(nav);
     nav.querySelectorAll('.nav-pill').forEach(link=>observer.observe(link));
   }
   document.fonts?.ready.then(()=>syncIndicator());
   reduce.addEventListener?.('change',()=>{if(noMotion()){navMotion?.cancel();navMotion=null;}});
   button.addEventListener('click',()=>{
     if(themeMotion)return;
     const theme=root.dataset.theme==='dark'?'light':'dark';
     const update=()=>{
       applyTheme(theme);
       try{globalThis.rotaPrefs?.set({theme});localStorage.setItem('rota-reference-theme',theme)}catch{}
       paint();
     };
     if(noMotion()||typeof document.startViewTransition!=='function'){update();return}
     const rect=button.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
     root.style.setProperty('--rota-reveal-x',x+'px');root.style.setProperty('--rota-reveal-y',y+'px');
     root.style.setProperty('--rota-reveal-r',Math.ceil(Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y)))+'px');
     root.classList.add('rota-theme-reveal');
     const current=document.startViewTransition(update);themeMotion=current;
     current.finished.catch(()=>{}).finally(()=>{if(themeMotion===current){root.classList.remove('rota-theme-reveal');themeMotion=null}});
   });
 });
 window.addEventListener('hashchange',reflect);
 window.addEventListener('rota:navigation',reflect);
 window.addEventListener('rota:navigation-target',event=>reflect(event.detail));
})();
