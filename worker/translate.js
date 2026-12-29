// Shows the program in another language. Records keep their stored text; only what is drawn on the screen changes.
// Every text is translated before the browser paints it: exact sentences first, then sentences with a changing part ({}).
(()=>{
  const messages=ROTA_WORDS,lang=ROTA_WORDS_LANGUAGE,locale=lang==='en'?'en-GB':'tr-TR',root=document.documentElement;
  window.rotaTranslated=lang;root.lang=lang;
  const letters=/[\p{L}%]/u,escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),same=s=>s.replace(/\s+/g,' ').trim();
  const patterns=Object.keys(messages).filter(k=>k.includes('{}')).map(key=>{
    const parts=key.split('{}'),fixed=parts.reduce((n,p)=>n+p.replace(/[^\p{L}]/gu,'').length,0),longest=parts.reduce((a,b)=>b.length>a.length?b:a,'');
    // Two changing parts side by side: the second one may be empty.
    const rule=parts.map((p,i)=>escape(p)+(i<parts.length-1?i&&!p||i===parts.length-2&&!parts[i+1]&&i?'(.*?)':'(.+?)':'')).join('');
    return {key,fixed,longest,rule:new RegExp('^'+rule+'$','su')};
  }).filter(p=>p.fixed>1).sort((a,b)=>b.fixed-a.fixed);
  const known=new Map(),written=new Set(),plural=/(^|[^\d.,\p{L}])1 ((?:open |new |more |active |unread |recorded |clashing |suitable )?)(group|day|night|record|passenger|guest|response|task|job|row|hour|minute|movement|room|seat|contract|operation|hotel|transfer|flight|project|choice|filter|alert|point)s\b/giu;
  const singular=text=>lang==='en'?text.replace(plural,'$11 $2$3').replace(/%(\d+(?:[.,]\d+)?)/g,'$1%'):text;
  const calendar=Object.fromEntries(('Ocak January Şubat February Mart March Nisan April Mayıs May Haziran June Temmuz July Ağustos August Eylül September Ekim October Kasım November Aralık December '+
    'Oca Jan Şub Feb Mar Mar Nis Apr May May Haz Jun Tem Jul Ağu Aug Eyl Sep Eki Oct Kas Nov Ara Dec Pazartesi Monday Salı Tuesday Çarşamba Wednesday Perşembe Thursday Cuma Friday Cumartesi Saturday Pazar Sunday '+
    'Pzt Mon Sal Tue Çar Wed Per Thu Cum Fri Cmt Sat Paz Sun').split(' ').reduce((list,w,i)=>(i%2?list.at(-1).push(w):list.push([w]),list),[]));
  function find(text,depth){
    if(Object.hasOwn(messages,text))return messages[text];
    if(!letters.test(text)||depth>4)return text;
    for(const p of patterns){
      if(!text.includes(p.longest))continue;
      const m=p.rule.exec(text);if(!m)continue;
      const values=m.slice(1);
      // A short rule such as "{} groups" fits only numbers and names, not the middle of a sentence.
      if(p.fixed<9&&values.some(v=>v&&(!/^[\p{Lu}\d“"(+−–—-]/u.test(v)||v.includes(' · ')&&!p.key.includes(' · '))))continue;
      let i=0;return messages[p.key].replace(/\{\}/g,()=>translate(values[i++],depth+1));
    }
    for(const mark of ['\n',' · ',' → ',', ',': ',' / ',' – ','. '])if(text.includes(mark)){
      const at=text.indexOf(mark),parts=mark===': '?[text.slice(0,at),text.slice(at+2)]:text.split(mark),next=parts.map(p=>translate(p,depth+1));
      if(next.some((p,i)=>p!==parts[i]))return next.join(mark);
    }
    // "Arrival 2", "+ Museum" and "Code:" when only the word is known, and dates written in words.
    const near=/^([+＋·–-]\s*)(.+)$/su.exec(text)||/^(.+?)(\s+[\d.,]+|\s*:)$/su.exec(text);
    if(near){const first=/\p{L}/u.test(near[1]),word=first?near[1]:near[2],next=translate(word,depth+1);if(next!==word)return first?next+near[2]:near[1]+next;}
    if(lang==='en'&&/\d/.test(text)){let all=true;const next=text.replace(/\p{L}+/gu,w=>calendar[w]||(all=false,w));if(all)return next;}
    return text;
  }
  function translate(text,depth=0){
    if(typeof text!=='string'||!letters.test(text))return text;
    const key=same(text);
    // The page reports our own changes too; a finished text is not translated again.
    if(written.has(key))return text;
    let next=known.get(key);
    if(next===undefined){next=singular(find(key,depth));if(known.size>6000){known.clear();written.clear();}known.set(key,next);if(next!==key&&!Object.hasOwn(messages,next))written.add(next);}
    return next===key?text:text.match(/^\s*/)[0]+next+text.match(/\s*$/)[0];
  }
  window.rotaTranslate=translate;
  const attributes=['title','placeholder','aria-label','alt','label'],skipped=new Set(['SCRIPT','STYLE','TEXTAREA','CODE']);
  // Pages for the customer and printed letters have a language of their own.
  const own=e=>!!e?.closest?.('[translate=no]');
  function text(node){
    const parent=node.parentElement;if(!parent||skipped.has(parent.tagName)||own(parent))return;
    // One Turkish word can need two English ones: "Araç" is a menu of vehicles, but one vehicle in a form.
    const next=lang==='en'&&parent.dataset?.rotaEnglish||translate(node.data);if(next===node.data)return;
    // The value sent with a form must stay the stored one.
    if(parent.tagName==='OPTION'&&!parent.hasAttribute('value'))parent.setAttribute('value',same(node.data));
    node.data=next;
  }
  function attribute(e,name){const now=e.getAttribute(name);if(!now||own(e))return;const next=translate(now);if(next!==now)e.setAttribute(name,next);}
  function all(node){
    if(node.nodeType===3)return text(node);
    if(node.nodeType!==1||skipped.has(node.tagName)&&node.tagName!=='TEXTAREA')return;
    const walk=document.createTreeWalker(node,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
    for(let n=node;n;n=walk.nextNode()){if(n.nodeType===3)text(n);else for(const name of attributes)if(n.hasAttribute(name))attribute(n,name);}
  }
  new MutationObserver(list=>{for(const m of list){
    if(m.type==='characterData')text(m.target);
    else if(m.type==='attributes')attribute(m.target,m.attributeName);
    else for(const n of m.addedNodes)all(n);
  }}).observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});
  all(root);
  // Words written in the style sheets, such as the column names of a table on a phone.
  function styled(rules){for(const rule of rules){
    const now=rule.style?.content,word=/^"(.*)"$/su.exec(now||'')?.[1];
    if(word){const next=translate(word);if(next!==word)rule.style.content=JSON.stringify(next);}
    if(rule.cssRules?.length)styled(rule.cssRules);
  }}
  document.addEventListener('DOMContentLoaded',()=>{for(const sheet of document.styleSheets)try{styled(sheet.cssRules);}catch{/* A sheet from another site cannot be read. */}});
  // Dates, numbers and the browser's own message boxes.
  const swap=l=>l==='tr-TR'||l==='tr'?locale:l;
  for(const name of ['DateTimeFormat','NumberFormat']){
    const Original=Intl[name];
    Intl[name]=new Proxy(Original,{construct:(T,[l,o])=>new T(swap(l),o),apply:(T,self,[l,o])=>new T(swap(l),o)});
  }
  for(const [Type,names] of [[Date,['toLocaleString','toLocaleDateString','toLocaleTimeString']],[Number,['toLocaleString']]])for(const name of names){
    const original=Type.prototype[name];Type.prototype[name]=function(l,o){return original.call(this,swap(l),o);};
  }
  for(const name of ['alert','confirm','prompt']){const original=window[name].bind(window);window[name]=(message,...more)=>original(translate(String(message??'')),...more);}
  for(const Type of [HTMLInputElement,HTMLSelectElement,HTMLTextAreaElement]){const original=Type.prototype.setCustomValidity;Type.prototype.setCustomValidity=function(message){return original.call(this,translate(message));};}
})();
