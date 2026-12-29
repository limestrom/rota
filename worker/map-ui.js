// The map of Türkiye. The drawing and the city places come from turkiye.json; nothing is loaded from outside.
const rotaMap=(()=>{
const MAP=/* MAP_DATA */null;
const SVG='<svg viewBox="0 0 1000 440" aria-hidden="true"><defs><linearGradient id="tmPaper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--bg-card)"/><stop offset="1" stop-color="var(--bg-card-soft)"/></linearGradient></defs><path class="tm-wave" d="M420 20q9-7 18 0t18 0M560 38q9-7 18 0t18 0M770 26q9-7 18 0t18 0M40 330q9-7 18 0t18 0M150 415q9-7 18 0t18 0M420 428q9-7 18 0t18 0M12 185q8-6 16 0"/><g class="tm-ground"></g><g class="tm-art"><path d="M545 178c-8 0-13 6-13 13 0 6 6 10 9 14h8c3-4 9-8 9-14 0-7-5-13-13-13zM542 207h6v5h-6zM572 200c-5 0-8 4-8 8 0 4 4 6 5 9h6c1-3 5-5 5-9 0-4-3-8-8-8zM570 219h4v3h-4z"/><path d="M930 196l16-24 8 11 7-8 13 21z"/></g><path class="tm-art-line" d="M640 85l14-18 9 10 8-11 16 19M330 120l9-12 7 8 6-7 9 11M318 366l12-15 8 9 9-13 14 19M598 330l12-13 8 8 8-10 11 15"/><path class="tm-route"/><g class="tm-stops"></g></svg>';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const city=name=>MAP.sehirler.find(c=>c.ad===name);
const text=(day,options)=>new Date(day+'T12:00:00Z').toLocaleDateString('tr-TR',{...options,timeZone:'UTC'});
const short=day=>day.slice(8)+'.'+day.slice(5,7),full=day=>text(day,{day:'numeric',month:'long',weekday:'long'});
const paxText=g=>g.pax===null?'yolcu sayısı girilmemiş':g.pax+' yolcu',title=g=>[g.name,g.displayName].filter(Boolean).join(' · ');
function canvas(){
  const box=el('div',null,'tm-canvas');box.innerHTML=SVG;
  const land=MAP.kara.join('');
  box.querySelector('.tm-ground').innerHTML='<path class="tm-shore" d="'+land+'"/><path class="tm-land" d="'+land+MAP.sakiz+'"/><path class="tm-lake" d="'+MAP.goller.join('')+'"/>';
  return box;
}
const curve=points=>points.map((p,i)=>{
  if(!i)return 'M'+p.x+' '+p.y;
  const q=points[i-1];return 'Q'+(p.x+q.x)/2+' '+((p.y+q.y)/2-Math.hypot(p.x-q.x,p.y-q.y)*.16)+' '+p.x+' '+p.y;
}).join('');
function route(box,names){
  const points=names.map(city).filter(Boolean),ns='http://www.w3.org/2000/svg';
  box.querySelector('.tm-route').setAttribute('d',curve(points));
  box.querySelector('.tm-stops').replaceChildren(...points.map(p=>{const c=document.createElementNS(ns,'circle');c.setAttribute('class','tm-stop');c.setAttribute('cx',p.x);c.setAttribute('cy',p.y);c.setAttribute('r',4);return c;}));
}
function labels(names){
  const places=[...new Set(names)].map(city).filter(Boolean);
  return places.map(c=>{
    const label=el('span',c.ad,'tm-city'),side=places.some(o=>o!==c&&Math.abs(o.x-c.x)<70&&o.y>c.y&&o.y-c.y<80);
    label.classList.toggle('side',side);label.style.left=c.x/10+'%';label.style.top=side?c.y/4.4+'%':'calc('+c.y/4.4+'% + 24px)';return label;
  });
}
// root: an empty element. {compact:true} draws only today's map, without the list and the day strip.
function mount(root,{compact=false}={}){
  let data=null,day=0,pick=null,timer=0,turn=0;
  const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const map=el('div',null,'tm-map'),area=canvas(),names=el('div'),marks=el('div'),say=el('p',null,'tm-say');
  say.setAttribute('role','status');area.append(names,marks);map.append(area);
  const legend=el('div',null,'tm-legend');
  {const s=el('span',null,'missing');s.append(el('i','!'),'Eksiği var');legend.append(s);}
  legend.append(el('span','Renk: grup'));
  legend.append(el('span','Büyüklük ve sayı: yolcu'));
  const box=el('div',null,compact?'tm-home':'tm-box'),days=el('div',null,'tm-days'),play=el('button','▶','tm-play'),strip=el('div',null,'tm-strip');
  const side=el('div',null,'tm-box tm-side'),head=el('h2'),list=el('ul',null,'tm-list'),lost=el('div',null,'tm-lost'),detail=el('div',null,'tm-detail');
  const sums={};
  box.append(map,legend);
  if(compact)root.replaceChildren(say,box);
  else{
    play.type='button';play.setAttribute('aria-label','Günleri oynat');play.hidden=still;
    strip.setAttribute('role','radiogroup');strip.setAttribute('aria-label','Gün');
    days.append(play,strip);box.append(days);side.append(head,list,lost,detail);
    const grid=el('div',null,'tm-grid'),top=el('div',null,'tm-head'),words=el('div'),sum=el('dl',null,'tm-sum');
    for(const [key,label] of [['groups','turdaki grup'],['pax','yolcu'],['missing','eksiği olan']]){const d=el('div');sums[key]=el('dd','–');d.append(el('dt',label),sums[key]);sum.append(d);}
    words.append(el('h1','Tur haritası'),el('p','Gruplar o gün hangi şehirdeyse orada durur. Bir gruba veya güne bas.'));
    top.append(words,sum);grid.append(box,side);root.replaceChildren(top,say,grid);
  }
  // A group keeps one colour on the map and in the list, whichever day is open.
  const hue=id=>'var(--hue-'+(Math.abs(Number(id)||0)%5+1)+'-solid)';
  const here=(g,n=day)=>g.where[n],stop=(g,n=day)=>{const at=here(g,n);return at&&at.stop>=0?g.stops[at.stop]:null;};
  const choose=id=>{pick=id;draw();};
  function mark(key,cls){
    let m=marks.querySelector('[data-key="'+key+'"]');
    if(!m){m=el('button',null,'tm-mark');m.type='button';m.dataset.key=key;m.append(el('span',null,'tm-dot'));marks.append(m);}
    m.style.setProperty('--tm-hue',hue(key.slice(1)));m.classList.toggle('missing',cls==='missing');m.classList.toggle('more',cls==='more');return m;
  }
  function drawMarks(on){
    const cities=new Map(),used=new Set();
    for(const g of on){const s=stop(g);if(s?.city)(cities.get(s.city)||cities.set(s.city,[]).get(s.city)).push(g);}
    for(const [name,groups] of cities){
      const c=city(name),many=groups.length>3,seen=many?[...groups].sort((a,b)=>(b.id===pick)-(a.id===pick)).slice(0,2):groups,slots=many?[...seen,null]:seen;
      slots.forEach((g,i)=>{
        const key=g?'g'+g.id:'more-'+MAP.sehirler.indexOf(c),m=mark(key,g?g.missing.length?'missing':'':'more'),dot=m.firstChild;used.add(key);
        m.style.left='calc('+c.x/10+'% + '+(i-(slots.length-1)/2)*34+'px)';m.style.top=c.y/4.4+'%';
        if(g){
          m.style.setProperty('--tm-size',Math.round(24+Math.sqrt(Math.min(g.pax||0,120))*2)+'px');dot.textContent=g.pax??'?';
          if(!compact)m.setAttribute('aria-pressed',String(g.id===pick));m.setAttribute('aria-label',title(g)+', '+name+', '+paxText(g)+(g.missing.length?', '+g.missing.length+' eksik':''));
          m.onclick=()=>compact?location.assign('/harita'):choose(g.id);
        }else{
          const rest=groups.filter(x=>!seen.includes(x));m.style.setProperty('--tm-size','32px');dot.textContent='+'+rest.length;m.removeAttribute('aria-pressed');
          m.setAttribute('aria-label',name+': '+rest.length+' grup daha');m.onclick=()=>{if(compact)return location.assign('/harita');choose(rest[0].id);list.querySelector('[data-id="'+rest[0].id+'"]')?.focus();};
        }
      });
    }
    for(const m of [...marks.children])if(!used.has(m.dataset.key))m.remove();
    names.replaceChildren(...labels([...cities.keys()]));
  }
  function drawDetail(g){
    detail.hidden=!g;if(!g)return;
    const at=here(g),s=stop(g),steps=el('ol',null,'tm-steps'),facts=el('dl',null,'tm-facts'),actions=el('div',null,'tm-actions');
    g.stops.forEach(x=>steps.append(el('li',x.label,x===s?'now':'')));
    for(const [k,v] of [['Rehber',g.guide||'Atanmadı'],['Araç',g.vehicle||'Atanmadı'],['Otel',at.gap?'Bu gün için otel girilmemiş':s?.hotel||'Girilmemiş'],...(g.last?[['Son tamamlanan',g.last]]:[])])facts.append(el('dt',k),el('dd',v));
    const missing=el('ul',null,'tm-missing');g.missing.forEach(x=>missing.append(el('li',x)));
    for(const [label,cls,href] of [['Grubu aç','btn primary','/gruplar/'+g.id],...(g.missing.length?[['Eksikleri gör','btn','/eksikler']]:[])]){const a=el('a',label,cls);a.href=href;actions.append(a);}
    const length=Math.round((Date.parse(g.departure)-Date.parse(g.arrival))/864e5)+1,nth=Math.round((Date.parse(data.days[day])-Date.parse(g.arrival))/864e5)+1;
    detail.replaceChildren(el('h3',title(g)),el('p',nth+'. gün / '+length+' · '+short(g.arrival)+' – '+short(g.departure)),steps,facts,...(g.missing.length?[missing]:[]),actions);
  }
  function draw(){
    const on=data.groups.filter(g=>here(g)).sort((a,b)=>b.missing.length-a.missing.length||(b.pax||0)-(a.pax||0)),placed=on.filter(g=>stop(g)?.city),away=on.filter(g=>!stop(g)?.city);
    if(!placed.some(g=>g.id===pick))pick=placed[0]?.id??null;
    const g=placed.find(x=>x.id===pick);
    drawMarks(placed);
    if(compact){route(area,[]);say.hidden=!!placed.length;say.textContent=on.length?'Bugün turda olan grupların şehri haritada bulunamadı.':'Bugün turda grup yok.';return;}
    route(area,g?g.stops.map(s=>s.city):[]);
    if(g)map.scrollTo({left:city(stop(g).city).x/1000*map.scrollWidth-map.clientWidth/2,behavior:still?'auto':'smooth'});
    const unknown=on.filter(x=>x.pax===null).length;
    sums.groups.textContent=on.length;sums.pax.textContent=on.reduce((n,x)=>n+(x.pax||0),0)+(unknown?' + ?':'');sums.pax.title=unknown?unknown+' grubun yolcu sayısı girilmemiş':'';sums.missing.textContent=on.filter(x=>x.missing.length).length;
    head.textContent=full(data.days[day]);
    const focused=list.contains(document.activeElement)?document.activeElement.dataset.id:null;
    list.replaceChildren(...(placed.length?placed.map(x=>{
      const li=el('li'),b=el('button',null,'tm-row'+(x.missing.length?' missing':''));b.type='button';b.dataset.id=x.id;b.setAttribute('aria-pressed',String(x.id===pick));
      b.style.setProperty('--tm-hue',hue(x.id));b.append(el('i'),el('b',title(x)),el('span',stop(x).city+' · '+paxText(x)));if(x.missing.length)b.append(el('em',x.missing.length+' eksik'));b.onclick=()=>choose(x.id);li.append(b);return li;
    }):[el('li',on.length?'Bu günün grupları haritada gösterilemiyor.':'Bu gün turda grup yok.','tm-say')]));
    if(focused)list.querySelector('[data-id="'+focused+'"]')?.focus();
    lost.hidden=!away.length;
    if(away.length){const ul=el('ul');ul.append(...away.map(x=>{const li=el('li'),a=el('a',title(x));a.href='/gruplar/'+x.id;li.append(a,' · '+(stop(x)?.label||'şehir girilmemiş'));return li;}));lost.replaceChildren(el('h3','Haritada yeri yok'),ul);}
    drawDetail(g);
    [...strip.children].forEach((b,i)=>{b.setAttribute('aria-checked',String(i===day));b.tabIndex=i===day?0:-1;});
  }
  const go=n=>{day=n;draw();strip.children[n]?.scrollIntoView({block:'nearest',inline:'nearest'});};
  const stopPlay=()=>{clearInterval(timer);timer=0;play.textContent='▶';play.setAttribute('aria-label','Günleri oynat');};
  function drawStrip(){
    const loads=data.days.map((_,i)=>data.groups.reduce((n,g)=>n+(g.where[i]?g.pax||0:0),0)),top=Math.max(1,...loads);
    strip.replaceChildren(...data.days.map((d,i)=>{
      const today=d===data.today,b=el('button',null,'tm-day'+(today?' today':'')),bar=el('i');b.type='button';b.setAttribute('role','radio');b.setAttribute('aria-label',full(d)+', '+loads[i]+' yolcu');b.title=full(d)+': '+loads[i]+' yolcu';
      bar.style.setProperty('--tm-load',loads[i]/top);b.append(bar,el('b',d.slice(8)),el('small',today?'Bugün':text(d,{weekday:'short'})));b.onclick=()=>{stopPlay();go(i);};return b;
    }));
  }
  strip.onkeydown=e=>{const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];if(!step||!data)return;e.preventDefault();stopPlay();go(Math.max(0,Math.min(data.days.length-1,day+step)));strip.children[day].focus();};
  play.onclick=()=>{if(timer)return stopPlay();if(!data)return;play.textContent='❚❚';play.setAttribute('aria-label','Durdur');timer=setInterval(()=>{if(!root.isConnected)return stopPlay();if(!document.hidden)go((day+1)%data.days.length);},1300);};
  async function load(){
    const mine=++turn;say.hidden=false;say.textContent='Harita yükleniyor…';box.hidden=side.hidden=!data;
    try{
      const wanted=compact?'':new URLSearchParams(location.search).get('gun'),r=await fetch('/api/map'+(wanted?'?gun='+encodeURIComponent(wanted):''),{cache:'no-store'}),out=await r.json();
      if(mine!==turn)return;if(!r.ok)throw Error(out.error);
      data=out;day=Math.max(0,out.days.indexOf(wanted||out.today));box.hidden=side.hidden=false;say.hidden=!out.failed.length;say.textContent=out.failed.length?out.failed.join(', ')+' okunamadı; bu konulardaki eksikler görünmüyor.':'';
      if(!compact)drawStrip();draw();
    }catch(e){
      if(mine!==turn)return;box.hidden=side.hidden=true;say.hidden=false;
      const again=el('button','Yeniden dene','btn');again.type='button';again.onclick=load;say.replaceChildren((e.message||'Harita okunamadı.')+' ',again);
    }
  }
  load();return {load};
}
// A still picture of the route with numbered stops, for the customer page. Returns null when no city is known.
function picture(cities){
  const ns='http://www.w3.org/2000/svg',node=(tag,attributes,text)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v);if(text!=null)e.textContent=text;return e;};
  const path=cities.map(city).filter(Boolean),stops=[...new Set(path)];if(!stops.length)return null;
  // Shows the part of the country the tour covers, always in the same proportions.
  const xs=stops.map(p=>p.x),ys=stops.map(p=>p.y),wide=Math.min(713,Math.max(420,Math.max(...xs)-Math.min(...xs)+220,(Math.max(...ys)-Math.min(...ys)+130)*600/370)),tall=wide*370/600;
  const place=(values,size,limit)=>Math.max(0,Math.min(limit-size,(Math.min(...values)+Math.max(...values)-size)/2)),long=Math.max(...xs)-Math.min(...xs)>600,box=long?[0,0,1000,440]:[place(xs,wide,1000),place(ys,tall,440),wide,tall],unit=box[2]/600*(matchMedia('(max-width:768px)').matches?1.5:1),svg=node('svg',{viewBox:box.join(' '),role:'img'});
  svg.append(node('path',{class:'pp-land',d:MAP.kara.join('')}),node('path',{class:'pp-line',d:curve(path)}));
  const taken=stops.map(p=>[p.x-13*unit,p.y-13*unit,p.x+13*unit,p.y+13*unit]),free=r=>r[0]>box[0]&&r[2]<box[0]+box[2]&&r[1]>box[1]&&r[3]<box[1]+box[3]&&!taken.some(t=>r[0]<t[2]&&r[2]>t[0]&&r[1]<t[3]&&r[3]>t[1]);
  stops.forEach((p,i)=>{
    const length=p.ad.length*8.6*unit,height=23*unit,spots=[[18*unit,8*unit,'start'],[-18*unit,8*unit,'end'],[0,34*unit,'middle'],[0,-20*unit,'middle'],[0,52*unit,'middle'],[0,-40*unit,'middle']];
    const area=([dx,dy,side])=>{const x=p.x+dx-(side==='end'?length:side==='middle'?length/2:0);return [x,p.y+dy-height*.8,x+length,p.y+dy+height*.2];};
    const spot=spots.find(s=>free(area(s)))||spots[0];taken.push(area(spot));
    svg.append(node('circle',{class:'pp-pin',cx:p.x,cy:p.y,r:12*unit}),node('text',{class:'num','font-size':12*unit,x:p.x,y:p.y+4.5*unit},i+1),node('text',{'font-size':15*unit,x:p.x+spot[0],y:p.y+spot[1],'text-anchor':spot[2]},p.ad));
  });
  return svg;
}
return Object.assign(mount,{picture});
})();
