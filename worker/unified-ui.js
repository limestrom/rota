// Used only for built-in authenticated HTML views, never user content.
const rotaPageTabs={
  '/grup-finans':'finance','/kontratlar':'contracts','/rezervasyonlar':'bookings','/belgeler':'docs','/ekip':'team',
  '/saha-gelen':'fieldInbox','/islem-gecmisi':'audit','/kisisel':'personal',
  '/bolge-girisi':'regions','/opsiyonel-turlar':'regions','/transferler':'transfers','/arac':'fleet','/ayarlar':'settings','/is-takibi':'projects','/operasyon-asistani':'assistant','/geri-bildirim':'feedback','/grup-excel':'groups',
  '/grup-program-excel':'monthly','/bolge-excel':'regions','/eksikler':'home','/harita':'map','/raporlar':'reports','/musteri-sayfasi':'groups','/rehber':'guide','/rehber/gruplar':'guideGroups','/rehber/satislar':'guideSales','/rehber/bildirimler':'guideReports','/telefon-kurulum':'settings','/hesabim':'account',
};
// Annotate static, allowlisted UI labels only. No record text, scripts, or option values.
// The same built-in page gives the same result, so a running copy of the program does this work once per page.
const rotaMarked=new Map();
function rotaMarkInterface(html){
  let marked=rotaMarked.get(html);
  if(marked===undefined){
    marked=rotaMarkPage(html);
    if(rotaMarked.size>=40)rotaMarked.delete(rotaMarked.keys().next().value);
    rotaMarked.set(html,marked);
  }
  return marked;
}
function rotaMarkPage(html){
  const decode=value=>value.replace(/&amp;/g,'&').replace(/&nbsp;/g,' ');
  const has=key=>Object.hasOwn(ROTA_INTERFACE_MESSAGES,key);
  const attr=value=>value.replace(/&/g,'&amp;').replace(/"/g,'&quot;');
  return html.split(/(<(?:script|style|textarea|svg|template)\b[^>]*>[\s\S]*?<\/(?:script|style|textarea|svg|template)>|<!--[\s\S]*?-->)/gi)
    .map((chunk,i)=>i%2?chunk:chunk
      .replace(/<(h[1-4]|title|a|button|label|summary|span|strong|small|th|p|div)(\b[^<>]*?)>([^<>]+)<\/\1>/gi,(whole,tag,attributes,value)=>{
        const key=decode(value.trim());
        return has(key)&&!attributes.includes('data-rota-copy=')?'<'+tag+attributes+' data-rota-copy="'+attr(key)+'">'+value+'</'+tag+'>':whole;
      })
      .replace(/<(input|nav|button|a)\b[^<>]*>/gi,tag=>tag.replace(/ (title|placeholder|aria-label)="([^"]+)"/g,(whole,name,value)=>{
        const key=decode(value);
        return has(key)?whole+' data-rota-copy-'+(name==='aria-label'?'aria':name)+'="'+attr(key)+'"':whole;
      }))
    ).join('');
}
// Shown texts that describe the demo; replaced only when real data is required.
const rotaRealTexts=[
  ['Balon ve Chios yalnızca kurgusal demo kaynaklarından okunur.','Balon ve Chios kaynakları henüz bağlı değil.'],
  ['Demo verisini yenile','Verileri yenile'],
  ['DEMO-101</text>','GRUP-101</text>'],
  ['DEMO-118</text>','GRUP-118</text>']
];
// Runs before anything is drawn, so a page never appears in one language and then changes to another. The demo opens in English.
const rotaLanguageStart=real=>'<script>window.rotaDefaultLanguage="'+(real?'tr':'en')+'";(()=>{let l;try{l=JSON.parse(localStorage.getItem("rota-device-prefs-v1")||"{}").interfaceLanguage}catch{}l=l||window.rotaDefaultLanguage;const f=l==="en"?"/assets/english.js?v='+ROTA_ASSET_KEYS['/assets/english.js']+'"'+(real?'':':l==="tr"?"/assets/demo-turkish.js?v='+ROTA_ASSET_KEYS['/assets/demo-turkish.js']+'"')+':"";if(f)document.write("<script src=\\""+f+"\\"><\\/script>")})()</script>';
const teamEscape=value=>String(value).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
function rotaUnifiedView(html,url,identity){
  const path=url.pathname;
  const base=rotaPageTabs[path]||(path.startsWith('/gruplar')
    ? url.searchParams.get('view')==='monthly'?'monthly':'groups':'home');
  const nav=identity.role==='guide'
    ?[{key:'guide',label:'Bugün',url:'/rehber'},{key:'guideGroups',label:'Gruplarım',url:'/rehber/gruplar'},{key:'guideSales',label:'Satışlarım',url:'/rehber/satislar'},{key:'guideReports',label:'Bildirimler',url:'/rehber/bildirimler'}]
    :rotaNav.filter(item=>!item.owner||identity.role==='owner');
  const brand=identity.role==='guide'?'/rehber':'/';
  const makeLink=(item,tool=false)=>'<a data-rota-tab="'+item.key+'" href="'+item.url.replaceAll('&','&amp;')+'" class="'+
    (tool?'rota-settings-link':'nav-pill'+(item.key===base?' active':''))+'"'+(item.key===base?' aria-current="page"':'')+(item.english?' data-rota-english="'+item.english+'"':'')+'>'+item.label+'</a>';
  const settingsLinks=nav.filter(i=>i.more).map(i=>makeLink(i,true)).join('');
  const header='<header class="floating-header-wrap rota-shell-header" data-rota-base="'+base+'"><div class="floating-header">'+
    '<a class="brand-island" href="'+brand+'"><span class="brand-mark" aria-hidden="true"></span><span><span class="brand-title">rota</span><span class="brand-sub">'+(identity.agencyName?teamEscape(identity.agencyName):'Operasyon Kokpiti')+'</span></span></a>'+
    '<nav class="nav-island" aria-label="Ana menü"><span class="rota-nav-slider" aria-hidden="true"></span>'+nav.filter(i=>!i.more).map(i=>makeLink(i)).join('')+'</nav>'+
    '<div class="tools-island">'+(identity.role==='guide'?'':'<a class="tool-btn" href="/gruplar?ara=1">Ara</a>')+'<button type="button" class="tool-btn tool-icon-btn" data-rota-theme aria-label="Koyu tema">☾&#xFE0E;</button>'+(identity.accounts?'<a class="rota-profile" href="'+(identity.role==='guide'?'/hesabim':'/ayarlar?bolum=hesap')+'" aria-label="Hesabım" hidden>':'<div class="rota-profile" hidden>')+'<i aria-hidden="true"></i><span></span>'+(identity.accounts?'</a>':'</div>')+'</div></div></header>';
  const skin=rotaLanguageStart(identity.realData)+'<link rel="icon" type="image/png" href="/rota-icon-192.png">'+(identity.catalogStored?'<script>window.rotaCatalogStored='+JSON.stringify(identity.catalogStored).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')+'</script>':'')+(identity.realData?'<script>window.rotaRealData=true</script>':'')+'<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/figtree-latin.woff2"><link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/figtree-latin-ext.woff2"><link data-rota-unified-css rel="stylesheet" href="/assets/unified.css?v='+ROTA_ASSET_KEYS['/assets/unified.css']+'"><script src="/assets/unified.js?v='+ROTA_ASSET_KEYS['/assets/unified.js']+'"></script>';
  const oldPaths={'bolge-girisi':'/bolge-girisi','chios':'/opsiyonel-turlar','balon':'/opsiyonel-turlar?tur=balon','operasyon-masasi':'/transferler','gece-transferleri':'/transferler?sekme=gece','vardiya-devir':'/transferler?sekme=devir','program-saha':'/transferler?sekme=saha','arac':'/arac','ayarlar':'/ayarlar','projeler':'/is-takibi','aylik-program':'/gruplar?view=operasyon'};
  const updateLinks=raw=>raw.replace(/href="(?:\/operasyon|\/)#([a-z-]+)"/g,(whole,key)=>oldPaths[key]?'href="'+oldPaths[key]+'"':whole);
  let page=updateLinks(html).replace('<!-- ROTA_SETTINGS_LINKS -->',()=>settingsLinks);
  if(identity.realData)for(const [from,to] of rotaRealTexts)page=page.replaceAll(from,to);
  page=rotaMarkInterface(page);
  if(identity.accounts)page=page.replace('data-rs-account hidden','data-rs-account');
  if(identity.role==='owner')page=page.replace('data-rs-team-admin hidden','data-rs-team-admin');
  const embedded=url.searchParams.get('ayar')==='1'&&(['/grup-program-excel','/bolge-excel','/grup-excel','/islem-gecmisi','/kontratlar'].includes(path)||/^\/gruplar\/\d+$/.test(path));
  if(embedded){
    const embeddedSkin=skin+'<style>html.rota-unified body{padding-top:0}body main{margin-top:0}body .rota-shell-header{display:none}</style>';
    return teamHTML(/<\/head>/i.test(page)?page.replace(/<\/head>/i,embeddedSkin+'</head>'):embeddedSkin+page);
  }
  const desk=['/','/operasyon','/bolge-girisi','/transferler','/arac','/ayarlar','/is-takibi'].includes(path.replace(/\/$/,'')||'/');
  const kind=html===HTML&&desk?'desk':html===GROUPS_HTML&&/^\/gruplar\/?$/.test(path)?'groups':html===CONTRACTS_HTML?'contracts':'';
  if(kind){
    // Name the screen from the first paint, so its layout does not change once the script starts.
    const opened={'/':'home','/operasyon':'home','/bolge-girisi':'regions','/transferler':'transfers','/arac':'fleet','/ayarlar':'settings'}[path.replace(/\/$/,'')||'/'];
    if(kind==='desk'&&opened)page=page.replace('<main class="surface">','<main class="surface" data-rota-active="'+opened+'">');
    page=page.replace(/<head>([\s\S]*?)<\/head>/i,(_m,head)=>'<head>'+head.replace(/<style(?=[\s>])/gi,'<style data-rota-route-style')+'</head>');
    page=page.replace(/<body>([\s\S]*)<\/body>/i,(_m,body)=>{
      const mounted=body.replace(/<script>([\s\S]*?)<\/script>\s*$/i,(_script,code)=>
        '<script data-rota-mount>window.rotaPageMount('+JSON.stringify(kind)+',function(routeScope){\n'+
        'const {window,document,history,fetch,setTimeout,setInterval,requestAnimationFrame,scrollTo}=routeScope;\n'+code+'\n});<\/script>');
      return '<body><div id="rotaRoute" data-rota-router="1" data-rota-page="'+kind+'">'+mounted+'</div></body>';
    });
  }
  const styled=/<\/head>/i.test(page)?page.replace(/<\/head>/i,skin+'</head>'):page.replace(/<main\b/i,skin+'<main');
  const demoBadge=identity.realData?'':'<aside aria-label="Deneme ortamı" class="rota-demo-badge">DEMO · Kurgusal veri</aside>';
  return teamHTML(/<body\b[^>]*>/i.test(styled)
    ? styled.replace(/<body\b[^>]*>/i,m=>m+rotaMarkInterface(header)+demoBadge)
    : styled.replace(/<main\b/i,rotaMarkInterface(header)+demoBadge+'<main'));
}
