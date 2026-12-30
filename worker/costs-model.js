// What a group costs the agency. Shared by the server and the group form.
// Prices live in their own record, never in the plan: the guide's screen and the customer's page are made from the plan.
const costKinds={hotel:'Otel',restaurant:'Restoran',museum:'Müze / bilet',flight:'Uçuş bileti',citytax:'City tax',tips:'Tip (bahşiş)',water:'Su',parking:'Otopark',other:'Diğer gider'};
const costPlanKinds=['hotel','restaurant','museum','flight'];
const costBases={person:'Kişi başı',personNight:'Kişi × gece',personDay:'Kişi × gün',night:'Gece başı',day:'Gün başı',once:'Tek sefer'};
const costPayments={account:'Cari hesap',cash:'Nakit',card:'Kredi kartı',mailorder:'Mail order',museumcard:'Müze kartı (SICPA)'};
const costRoomNames={single:'Single',twin:'Twin',double:'Double',triple:'Triple',quadruple:'Quadruple'};
const costKey=value=>String(value??'').trim().toLocaleLowerCase('tr-TR').replace(/\s+/g,' ');
const costNights=(from,to)=>from&&to&&to>from?Math.round((Date.parse(to)-Date.parse(from))/864e5):0;
const costNumber=(value,max,digits=0)=>{
  if(value===undefined||value===null||value==='')return null;
  const n=Number(value),step=10**digits;
  return Number.isFinite(n)&&n>=0&&n<=max&&(digits||Number.isInteger(n))?Math.round(n*step)/step:undefined;
};
// Checks one saved line. Blank fields are left out; a wrong value refuses the whole line.
function costLine(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||!Object.hasOwn(costKinds,raw.kind))return null;
  const out={kind:raw.kind};
  for(const [key,max] of Object.entries({id:80,item:180,date:10,currency:3,contractId:80,note:500})){
    const value=raw[key]??'';if(typeof value!=='string'||value.trim().length>max)return null;
    if(value.trim())out[key]=value.trim();
  }
  if(!out.id||!/^[A-Z]{3}$/.test(out.currency||'')||out.date&&!/^20\d\d-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(out.date))return null;
  if(raw.ref!=null){
    if(!costPlanKinds.includes(raw.kind)||typeof raw.ref!=='object')return null;
    const ref={};for(const key of ['name','date','meal','flight']){const value=raw.ref[key]??'';if(typeof value!=='string'||value.length>180)return null;if(value)ref[key]=value;}
    if(!ref.name&&!ref.flight)return null;
    out.ref=ref;
  }else if(!out.item)return null;
  for(const [key,max,digits] of [['price',99999999,2],['sale',99999999,2],['penalty',99999999,2],['count',9999,0],['times',999,0],['free',9999,0]]){
    const value=costNumber(raw[key],max,digits);if(value===undefined)return null;if(value!==null)out[key]=value;
  }
  for(const key of ['rates','saleRates'])if(raw[key]!=null){
    if(typeof raw[key]!=='object')return null;
    const rates={};for(const room of Object.keys(costRoomNames)){const value=costNumber(raw[key][room],99999999,2);if(value===undefined)return null;if(value!==null)rates[room]=value;}
    if(Object.keys(rates).length)out[key]=rates;
  }
  for(const [key,names] of [['basis',costBases],['payment',costPayments],['freeRoom',costRoomNames]])if(raw[key]){if(!Object.hasOwn(names,raw[key]))return null;out[key]=raw[key];}
  if(raw.guidePays===true)out.guidePays=true;
  return out;
}
function costLines(raw){
  if(!Array.isArray(raw)||raw.length>400)return null;
  const lines=raw.map(costLine);
  return lines.every(Boolean)&&new Set(lines.map(x=>x.id)).size===lines.length?lines:null;
}
// Everything in the plan that is paid for.
function costSources(plan){
  const rows=name=>(Array.isArray(plan?.[name])?plan[name]:[]).filter(row=>row&&typeof row==='object'),days=(type,kind)=>rows('days').filter(d=>d.type===type&&d.title).map(d=>({kind,name:d.title,date:d.date||'',meal:kind==='restaurant'?d.meal||'Öğle yemeği':'',menu:d.menu||'',pax:Number(d.pax)||0}));
  return [
    ...rows('hotels').filter(h=>h.hotel).map(h=>({kind:'hotel',name:h.hotel,date:h.checkIn||'',nights:costNights(h.checkIn,h.checkOut),rooms:h.rooms||null,cancelled:h.status==='İptal'})),
    ...days('Restoran','restaurant'),...days('Müze','museum'),
    ...rows('flights').filter(f=>f.flight&&f.id).map(f=>({kind:'flight',name:f.flight,flight:String(f.id),date:f.date||'',type:f.kind||'',pax:Number(f.pax)||0}))
  ].sort((a,b)=>a.date.localeCompare(b.date));
}
const costRef=source=>({name:source.name,date:source.date,...(source.meal?{meal:source.meal}:{}),...(source.flight?{flight:source.flight}:{})});
// Puts each price next to its plan record. A record may move to another day and keep its price;
// when its name changes the price stays visible as "lost" and is never given to another supplier.
function costRows(plan,lines){
  const sources=costSources(plan),left=new Set(lines.filter(line=>line.ref)),rows=sources.map(source=>({kind:source.kind,source,line:null}));
  const same=(ref,s)=>s.flight?ref.flight===s.flight:costKey(ref.name)===costKey(s.name)&&(ref.meal||'')===s.meal;
  const hotel=(ref,s)=>costKey(ref.name)===costKey(s.name);
  for(const exact of [true,false])for(const row of rows){
    if(row.line)continue;
    const found=[...left].find(line=>line.kind===row.kind&&(row.kind==='hotel'?hotel:same)(line.ref,row.source)&&(!exact||(line.ref.date||'')===row.source.date));
    if(found){row.line=found;left.delete(found);}
  }
  return [...rows,...lines.filter(line=>!line.ref).map(line=>({kind:line.kind,source:null,line})),...[...left].map(line=>({kind:line.kind,source:null,line,lost:true}))];
}
// Quantities come from the plan unless one was typed. Free rooms and people lower the cost, not the sale.
function costAmount(row,group){
  const {source,line,kind}=row,people=group?.actualPax??group?.pax??0,cents=value=>Math.round((value||0)*100),penalty=cents(line?.penalty);
  // A quantity left at the planned PAX follows the real PAX once that is known.
  const auto=source?.pax&&source.pax!==group?.pax?source.pax:people,off={cost:penalty,sale:0,penalty,missing:false,units:0,auto,times:0};
  if(row.lost)return {...off,cost:0,penalty:0};
  if(source?.cancelled)return off;
  if(kind==='hotel'&&source){
    const own=Object.values(source.rooms||{}).some(Boolean),rooms=own?source.rooms:group?.rooms||{},types=Object.keys(costRoomNames).filter(key=>rooms[key]>0),nights=line?.times??source.nights;
    const sum=rates=>types.reduce((n,key)=>n+rooms[key]*cents(rates?.[key]),0),units=types.reduce((n,key)=>n+rooms[key],0);
    const freeRoom=line?.freeRoom||['double','twin','single','triple','quadruple'].find(key=>types.includes(key)),free=Math.min(line?.free||0,rooms[freeRoom]||0);
    return {cost:nights*(sum(line?.rates)-free*cents(line?.rates?.[freeRoom]))+penalty,sale:nights*sum(line?.saleRates),penalty,units,rooms,types,freeRoom,auto:units,times:nights,missing:!units||!nights||types.some(key=>line?.rates?.[key]==null)};
  }
  const nights=costNights(group?.arrival,group?.departure),basis=line?.basis||'person',perPerson=basis.startsWith('person');
  const units=perPerson?line?.count??auto:1,times=/night/i.test(basis)?line?.times??nights:/day/i.test(basis)?line?.times??nights+1:perPerson?1:line?.times??1;
  return {cost:Math.max(0,units-(perPerson?line?.free||0:0))*times*cents(line?.price)+penalty,sale:units*times*cents(line?.sale),penalty,units,auto,times,missing:line?.price==null};
}
function costTotals(rows,group){
  const totals=new Map();let missing=0,lost=0;
  for(const row of rows){
    if(row.lost){lost++;continue;}
    const amount=costAmount(row,group);if(amount.missing)missing++;
    if(!row.line||!amount.cost&&!amount.sale)continue;
    const code=row.line.currency,sum=totals.get(code)||{currency:code,cost:0,sale:0,guide:0,penalty:0};
    sum.cost+=amount.cost;sum.sale+=amount.sale;sum.penalty+=amount.penalty;if(row.line.guidePays)sum.guide+=amount.cost;
    totals.set(code,sum);
  }
  return {totals:[...totals.values()].sort((a,b)=>a.currency.localeCompare(b.currency)),missing,lost};
}
// Contracts of the same hotel or restaurant that are valid on that day. A menu or meal written on both sides must agree.
function costContracts(contracts,source){
  if(!source||!['hotel','restaurant'].includes(source.kind))return [];
  const meal=value=>costKey(value).split(' ')[0];
  return contracts.filter(c=>c.kind===source.kind&&!c.archived&&c.status!=='Pasif'&&costKey(c.name)===costKey(source.name)&&(!source.date||(!c.validFrom||c.validFrom<=source.date)&&(!c.validTo||source.date<=c.validTo))
    &&(source.kind==='hotel'||(!source.menu||costKey(source.menu)===costKey(c.menuName))&&(!c.meal||meal(c.meal)===meal(source.meal))));
}
function costFromContract(line,contract){
  const next={...line,contractId:contract.id,currency:contract.currency};
  if(contract.kind==='restaurant')return {...next,price:contract.price};
  return {...next,rates:{...line.rates,...Object.fromEntries([['single',contract.singleRate],['twin',contract.doubleRate],['double',contract.doubleRate],['triple',contract.tripleRate]].filter(([,rate])=>rate!=null))}};
}
