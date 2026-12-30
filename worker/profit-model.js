// Profit and loss of a group: what was offered (the quotation) next to what the group really brings and costs.
// Shared by the server and the group form. Uses costs-model.js and sales-model.js. All results are in the currency of the quotation.
const profitCostNames={...costKinds,guide:'Rehber ücreti'};
const profitIncomeNames={tour:'Tur satışı',single:'Tek kişilik oda farkı',optional:'Opsiyonel tur kârı',shop:'Mağaza komisyonu'};
// Checks the saved quotation. Blank fields are left out; a wrong value refuses the whole record.
function profitQuote(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||!/^[A-Z]{3}$/.test(raw.currency||''))return null;
  const out={currency:raw.currency};
  for(const [key,max] of Object.entries({ref:100,projectId:80,date:10,note:500})){
    const value=raw[key]??'';if(typeof value!=='string'||value.trim().length>max)return null;
    if(value.trim())out[key]=value.trim();
  }
  if(out.date&&!saleDate(out.date))return null;
  for(const [key,max,digits] of [['pax',9999,0],['free',9999,0],['price',9999999,2],['singles',9999,0],['single',9999999,2],['optional',99999999,2],['shop',99999999,2]]){
    const value=costNumber(raw[key],max,digits);if(value===undefined)return null;if(value!==null)out[key]=value;
  }
  for(const [name,max,digits,known] of [['costs',99999999,2,key=>Object.hasOwn(profitCostNames,key)],['rates',1000000,6,key=>/^[A-Z]{3}$/.test(key)&&key!==out.currency]]){
    if(raw[name]==null)continue;
    if(typeof raw[name]!=='object'||Array.isArray(raw[name])||Object.keys(raw[name]).length>40)return null;
    const values={};
    for(const [key,item] of Object.entries(raw[name])){const value=costNumber(item,max,digits);if(!known(key)||value===undefined)return null;if(value!==null&&(name==='costs'||value>0))values[key]=value;}
    if(Object.keys(values).length)out[name]=values;
  }
  return out;
}
// "quote" may be null: then only the real side is filled. An amount whose rate is unknown is reported, never guessed.
function profitView({group,lines,book,quote}){
  const cents=value=>Math.round((value||0)*100),costs=costRows(group.operationalPlan,lines),costSum=costTotals(costs,group),saleSum=saleTotals(book,group);
  const currency=quote?.currency||costSum.totals.toSorted((a,b)=>b.cost-a.cost)[0]?.currency||saleSum.totals[0]?.currency||'EUR',unrated=new Set();
  const convert=parts=>parts.reduce((sum,[code,amount])=>{
    if(!amount||code===currency)return sum+amount;
    const rate=quote?.rates?.[code];if(!rate){unrated.add(code);return sum;}
    return sum+Math.round(amount*rate);
  },0);
  const guests=group.actualPax??group.pax??0,rooms=Object.values(group.rooms||{}).some(Boolean)?group.rooms.single||0:quote?.singles||0,priced=quote?.price!=null;
  const row=(key,side,label,plan,parts)=>({key,side,label,plan,actual:convert(parts),parts:parts.filter(([,amount])=>amount)});
  const optional=value=>value==null?null:cents(value);
  const income=[
    row('tour','income',profitIncomeNames.tour,priced?Math.max(0,(quote.pax??group.pax??0)-(quote.free||0))*cents(quote.price):null,
      priced?[[currency,Math.max(0,guests-(quote.free||0))*cents(quote.price)]]:costSum.totals.map(t=>[t.currency,t.sale])),
    row('single','income',profitIncomeNames.single,quote?.single!=null?(quote.singles||0)*cents(quote.single):null,[[currency,rooms*cents(quote?.single)]]),
    row('optional','income',profitIncomeNames.optional,optional(quote?.optional),saleSum.totals.map(t=>[t.currency,t.tourProfit])),
    row('shop','income',profitIncomeNames.shop,optional(quote?.shop),saleSum.totals.map(t=>[t.currency,t.commission]))
  ];
  const expense=Object.entries(profitCostNames).map(([key,label])=>row(key,'expense',label,optional(quote?.costs?.[key]),
    key==='guide'?saleSum.totals.map(t=>[t.currency,t.fees]):costTotals(costs.filter(x=>x.kind===key),group).totals.map(t=>[t.currency,t.cost])));
  const rows=[...income,...expense],planned=priced&&expense.some(x=>x.plan!=null),sum=(list,key)=>list.reduce((n,x)=>n+(x[key]||0),0);
  const side=(key,pax)=>{const inc=sum(income,key),out=sum(expense,key),profit=inc-out;return {income:inc,expense:out,profit,margin:inc?profit/inc*100:null,perGuest:pax?Math.round(profit/pax):null,pax};};
  return {currency,rows,plan:planned?side('plan',quote.pax??group.pax??0):null,actual:side('actual',guests),fromQuote:priced,unrated:[...unrated].sort(),missing:costSum.missing+saleSum.missing,lost:costSum.lost,open:saleSum.open};
}
// Takes today's costs as the plan, for the planned number of guests. Returns null while a rate is missing.
function profitFreeze({group,lines,book,quote}){
  const view=profitView({group:{...group,actualPax:null,pax:quote.pax??group.pax},lines,book:{...book,sales:[]},quote});
  return view.unrated.length?null:Object.fromEntries(view.rows.filter(x=>x.side==='expense'&&x.actual).map(x=>[x.key,x.actual/100]));
}
// Sheets of the Excel file. "say" puts a label into the language of the screen.
function profitSheets({group,lines,book,quote,finance=[],project=''},say=text=>text){
  const input={group,lines,book,quote},v=profitView(input),n=value=>value==null?'':value/100,c=v.currency,head=(...names)=>names.map(say),payment=key=>key?say({...costPayments,...salePayments}[key]||key):'';
  const total=(label,key)=>[say('Toplam'),say(label),v.plan?n(v.plan[key]):'',n(v.actual[key]),v.plan?n(v.actual[key]-v.plan[key]):'',c];
  const costs=costRows(group.operationalPlan,lines).filter(x=>!x.lost),sales=saleRows(group.operationalPlan,book.sales).filter(x=>!x.lost);
  return [
    [say('Kâr ve zarar'),[head('Tür','Kalem','Plan','Gerçek','Fark','Döviz'),
      ...v.rows.filter(x=>x.plan||x.actual||x.parts.length).map(x=>[say(x.side==='income'?'Gelir':'Gider'),say(x.label),n(x.plan),n(x.actual),x.plan==null?'':n(x.actual-x.plan),c]),
      total('Toplam gelir','income'),total('Toplam gider','expense'),total('Kâr','profit'),
      ...[['Kişi başı kâr','perGuest']].map(([label,key])=>[say('Toplam'),say(label),n(v.plan?.[key]),n(v.actual[key]),'',c]),
      ...[['Kâr oranı %','margin']].map(([label,key])=>[say('Toplam'),say(label),v.plan?.[key]==null?'':Math.round(v.plan[key]*10)/10,v.actual[key]==null?'':Math.round(v.actual[key]*10)/10,'',''])]],
    [say('Grup'),[head('Bilgi','Değer'),...[['Grup kodu',group.name],['Grup adı',group.displayName||''],['Acente',group.agency||''],['Geliş tarihi',group.arrival],['Dönüş tarihi',group.departure],['PAX',group.pax??''],['Gerçek PAX',group.actualPax??''],
      ['Kotasyon no',quote?.ref||''],['Kotasyon işi',project],['Kotasyon tarihi',quote?.date||''],['Kişi başı satış',quote?.price??''],['Not',quote?.note||''],...Object.entries(quote?.rates||{}).map(([code,rate])=>['1 '+code+' = '+c,rate]),
      ['Fiyatı eksik kayıt',v.missing],['Kuru eksik döviz',v.unrated.join(', ')]].map(([label,value])=>[say(label),value])]],
    [say('Maliyetler'),[head('Tür','Ad','Tarih','Adet','Gece / gün','Maliyet','Döviz','Ödeme şekli','Rehber öder'),...costs.map(x=>{const a=costAmount(x,group);return [say(costKinds[x.kind]),x.source?.name||x.line.item,x.source?.date||x.line?.date||'',a.units,a.times,a.missing?say('Fiyat eksik'):n(a.cost),x.line?.currency||'',payment(x.line?.payment),x.line?.guidePays?say('Evet'):''];})]],
    [say('Satışlar'),[head('Tür','Ad','Tarih','Kişi sayısı','Satış','Banka kesintisi','Maliyet','Kâr / komisyon','Döviz','Ödeme şekli'),...sales.map(x=>{const a=saleAmount(x);return [say(saleTypes[x.type]),saleField(x,'name')||'',saleField(x,'date')||'',saleField(x,'people')??'',n(a.sale),n(a.cut),a.missing?'':n(a.cost),a.missing?say('Maliyet eksik'):n(a.profit),saleField(x,'currency'),payment(x.record?.payment)];})]],
    [say('Rehber'),[head('Tür','Rehber','Açıklama','Gün','Tutar','Döviz','Not'),...book.fees.map(x=>[say('Rehber ücreti'),x.person,[x.service,x.language].filter(Boolean).join(' · '),x.days??saleTripDays(group),n(saleFee(x,group)),x.currency,x.note||'']),...book.advances.map(x=>[say('Verilen avans'),x.person,x.date||'','',x.amount,x.currency,x.note||''])]],
    [say('Finans kayıtları'),[head('Döviz','Gelir','Gider','Net'),...finance.map(x=>[x.currency,...[x.income,x.out,x.income-x.out].map(value=>value/10**x.digits)])]]
  ];
}
