// Optional tours and shop sales of a group, the guide's fee and advances. Uses the number helpers of costs-model.js.
const saleTypes={tour:'Opsiyonel tur',shop:'Mağaza'};
const salePayments={cash:'Nakit',card:'Kredi kartı',mailorder:'Mail order',account:'Cari hesap'};
const saleLists=['sales','fees','advances'];
const saleDate=value=>/^20\d\d-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(value);
// Checks one record of a list. Blank fields are left out; a wrong value refuses the record.
function saleClean(list,raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const out={},text=(key,max)=>{const value=raw[key]??'';if(typeof value!=='string'||value.trim().length>max)return false;if(value.trim())out[key]=value.trim();return true;};
  const number=(key,max,digits)=>{const value=costNumber(raw[key],max,digits);if(value===undefined)return false;if(value!==null)out[key]=value;return true;};
  if(!text('id',80)||!out.id||!text('currency',3)||!/^[A-Z]{3}$/.test(out.currency||'')||!text('note',500)||!text('date',10)||out.date&&!saleDate(out.date))return null;
  if(raw.payment){if(!Object.hasOwn(salePayments,raw.payment))return null;out.payment=raw.payment;}
  if(list==='fees')return ['person','service','language'].every(key=>text(key,120))&&out.person&&number('days',366,1)&&number('rate',9999999,2)?out:null;
  if(list==='advances')return text('person',120)&&out.person&&number('amount',99999999,2)&&out.amount?out:null;
  if(!Object.hasOwn(saleTypes,raw.type)||!text('name',180)||!text('link',80)||!out.name&&!out.link)return null;
  out.type=raw.type;
  const numbers=raw.type==='tour'?[['people',9999,0],['price',9999999,2],['cost',9999999,2],['fixedCost',99999999,2],['cut',100,2]]:[['people',9999,0],['amount',99999999,2],['rate',100,2],['commission',99999999,2]];
  if(!numbers.every(args=>number(...args)))return null;
  if(raw.buyers!=null&&raw.type==='tour'){
    if(!Array.isArray(raw.buyers)||raw.buyers.length>300||raw.buyers.some(x=>typeof x!=='string'||x.trim().length>140))return null;
    const names=raw.buyers.map(x=>x.trim()).filter(Boolean);if(names.length)out.buyers=names;
  }
  for(const key of ['held','checked'])if(raw[key]===true)out[key]=true;
  return out;
}
// Tours sold before the trip are kept in the plan; only their cost is added here.
function saleRows(plan,sales){
  const left=new Set(sales),tours=(Array.isArray(plan?.optionalTours)?plan.optionalTours:[]).filter(t=>t?.linkId&&t.name);
  const rows=tours.map(source=>{const record=sales.find(x=>x.link===source.linkId)||null;if(record)left.delete(record);return {type:'tour',source,record};});
  return [...rows,...[...left].map(record=>({type:record.type,source:null,record,...(record.link?{lost:true}:{})}))].sort((a,b)=>String(saleField(a,'date')||'9999').localeCompare(String(saleField(b,'date')||'9999')));
}
function saleField(row,key){
  if(row.source&&key==='people')return row.source.purchasers?.length||0;
  if(row.source&&['name','date','price','currency'].includes(key))return row.source[key]||(key==='currency'?'USD':key==='price'?0:'');
  return row.record?.[key]??(key==='people'?row.record?.buyers?.length??null:undefined);
}
function saleAmount(row){
  const cents=value=>Math.round((value||0)*100),r=row.record||{};
  if(row.lost)return {sale:0,cut:0,net:0,cost:0,profit:0,missing:false};
  if(row.type==='shop'){const sale=cents(r.amount),profit=r.commission!=null?cents(r.commission):Math.round(sale*(r.rate||0)/100);return {sale,cut:0,net:sale,cost:0,profit,missing:r.commission==null&&r.rate==null};}
  const people=saleField(row,'people')||0,sale=people*cents(saleField(row,'price')),cut=Math.round(sale*(r.cut||0)/100),cost=people*cents(r.cost)+cents(r.fixedCost);
  return {people,sale,cut,net:sale-cut,cost,profit:sale-cut-cost,missing:r.cost==null&&r.fixedCost==null};
}
const saleTripDays=group=>group?.arrival&&group?.departure?costNights(group.arrival,group.departure)+1:0;
const saleFee=(fee,group)=>Math.round((fee.days??saleTripDays(group))*Math.round((fee.rate||0)*100));
// "expenses" are the costs marked as paid by the guide, by currency. A plus balance is owed to the guide, a minus one comes back to the office.
function saleTotals(book,group,expenses=[]){
  const totals=new Map(),at=code=>totals.get(code)||totals.set(code,{currency:code,tourSale:0,tourProfit:0,shopSale:0,commission:0,fees:0,expenses:0,advances:0,held:0,balance:0}).get(code);
  let missing=0,open=0;
  for(const row of saleRows(group?.operationalPlan,book.sales)){
    if(row.lost)continue;
    const a=saleAmount(row),sum=a.sale||a.profit?at(saleField(row,'currency')):null;
    if(row.record&&!row.record.checked&&row.record.source==='guide')open++;
    if(a.missing&&a.sale)missing++;
    if(!sum)continue;
    if(row.type==='shop'){sum.shopSale+=a.sale;sum.commission+=a.profit;}else{sum.tourSale+=a.sale;if(!a.missing)sum.tourProfit+=a.profit;}
    if(row.type==='tour'&&row.record?.held)sum.held+=a.sale;
  }
  for(const fee of book.fees)if(saleFee(fee,group))at(fee.currency).fees+=saleFee(fee,group);
  for(const x of book.advances)at(x.currency).advances+=Math.round(x.amount*100);
  for(const x of expenses)if(x.guide)at(x.currency).expenses+=x.guide;
  for(const t of totals.values())t.balance=t.fees+t.expenses-t.advances-t.held;
  return {totals:[...totals.values()].sort((a,b)=>a.currency.localeCompare(b.currency)),missing,open};
}
