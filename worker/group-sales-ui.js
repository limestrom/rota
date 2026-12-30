// The "Guide and sales" tab of the group form: optional tours, shops, the guide's fee and advances.
let saleSaved=null,saleWork={sales:[],fees:[],advances:[]},salesDirty=false,saleFor=0,saleShown=[];
const saleOpen=new Set(),saleCopy=book=>structuredClone(Object.fromEntries(saleLists.map(list=>[list,book[list]])));
const salePerson=()=>String($('groupForm').elements.guides.value||'').split(/[;,/\n]+/)[0].trim();
const saleCurrency=()=>saleWork.sales.at(-1)?.currency||costCurrency();
function saleMark(changed=true){
  salesDirty=changed;$('saveSales').hidden=!changed;$('saleMessage').className='message';$('saleMessage').textContent=changed?'Satışlar değişti · kaydedilmedi':saleSaved?'Satışlar kayıtlı':'';
}
async function saleLoad(){
  const id=editing?.id||0;if(salesDirty&&saleFor===id)return;
  if(saleFor!==id){saleFor=id;saleSaved=null;saleWork={sales:[],fees:[],advances:[]};saleOpen.clear();saleMark(false)}
  if(!id)return;
  if(!saleSaved)$('saleList').innerHTML='<div class="ops-empty">Satışlar yükleniyor…</div>';
  try{const data=await api('/api/group-sales?group='+id);if(saleFor!==id||salesDirty)return;saleSaved=saleCopy(data);saleWork=saleCopy(data);saleMark(false);renderSales();renderProfit()}
  catch(error){if(saleFor===id&&!salesDirty){$('saleMessage').className='message error';$('saleMessage').textContent=error.message;if(!saleSaved)$('saleList').innerHTML='<div class="ops-empty">Satışlar açılamadı. Sayfayı yenileyip tekrar dene.</div>'}}
}
const saleGroup=()=>({...editing,operationalPlan:costPlan()});
const saleNumber=(field,label,value,more='',step='0.01')=>'<label class="field">'+esc(label)+'<input data-sale="'+field+'" type="number" inputmode="decimal" min="0" step="'+step+'" value="'+esc(value??'')+'" '+more+'></label>';
const saleText=(field,label,value,more='',cls='')=>'<label class="field '+cls+'">'+esc(label)+'<input data-sale="'+field+'" maxlength="'+(field==='note'?500:field==='name'?180:120)+'" value="'+esc(value||'')+'" '+more+'></label>';
const saleDay=value=>'<label class="field">Tarih<input data-sale="date" type="date" value="'+esc(value||'')+'"></label>';
const saleCode=value=>{const codes=[...new Set([value,...rotaChoices(rotaCatalog(),'currencies').map(([id])=>id)].filter(Boolean))];return '<label class="field">Döviz<select data-sale="currency">'+codes.map(code=>'<option'+(code===value?' selected':'')+'>'+esc(code)+'</option>').join('')+'</select></label>'};
const salePay=value=>'<label class="field">Ödeme şekli<select data-sale="payment">'+costOptions(salePayments,value,'Seçilmedi')+'</select></label>';
const saleTick=(field,label,value)=>'<label class="ge-check"><input type="checkbox" data-sale="'+field+'"'+(value?' checked':'')+'> '+esc(label)+'</label>';
function saleLook(item){
  const {list,row}=item,r=row.record,group=saleGroup();
  if(list==='fees'){const total=saleFee(r,group),days=r.days??saleTripDays(group);return {name:r.person||'Rehber',small:[r.service,r.language].filter(Boolean).join(' · '),formula:days+' gün',sum:costText(total,r.currency),state:r.rate==null?'missing':''}}
  if(list==='advances')return {name:r.person||'Rehber',small:r.date?dateText(r.date):'',formula:salePayments[r.payment]||'',sum:costText(Math.round((r.amount||0)*100),r.currency),state:r.amount?'':'missing'};
  const a=saleAmount(row),currency=saleField(row,'currency'),people=saleField(row,'people'),fresh=r?.source==='guide'&&!r.checked;
  if(row.lost)return {name:r.name||'Opsiyonel tur',small:'',formula:'',sum:'Planda bulunamadı',state:'lost'};
  return {name:saleField(row,'name')||saleTypes[row.type],small:[saleField(row,'date')?dateText(saleField(row,'date')):'',row.source?'Önceden satıldı':r?.source==='guide'?r.by:''].filter(Boolean).join(' · '),fresh,
    formula:[people?people+' kişi':'','Satış: '+costText(a.sale,currency)].filter(Boolean).join(' · '),sum:a.missing?(row.type==='shop'?'Komisyon eksik':'Maliyet eksik'):(row.type==='shop'?'Komisyon: ':'Kâr: ')+costText(a.profit,currency),state:a.missing?'missing':''};
}
function saleFields({list,row},index){
  const r=row.record||{},drop='<button class="btn danger" type="button" data-sale-remove="'+index+'">'+(row.source?'Maliyeti sil':'Sil')+'</button>',foot=ticks=>'<div class="ge-cost-foot"><div class="ge-cost-actions">'+ticks+'</div>'+(row.record?drop:'')+'</div>';
  if(row.lost)return '<p class="ge-cost-hint">Bu maliyetin bağlı olduğu tur planda silinmiş. Tutar toplama katılmıyor. Gerekmiyorsa sil.</p>'+foot('');
  const note=saleText('note','Not',r.note,'','ge-cost-wide');
  if(list==='fees')return '<div class="ge-cost-grid">'+saleText('person','Rehber',r.person,'list="guideOptions" required','ge-cost-wide')+saleText('service','Hizmet',r.service,'list="saleServices"')+saleText('language','Dil',r.language)+saleNumber('days','Gün',r.days,'placeholder="'+saleTripDays(editing)+'"','0.5')+saleNumber('rate','Günlük ücret',r.rate)+saleCode(r.currency)+note+'</div>'+foot('');
  if(list==='advances')return '<div class="ge-cost-grid">'+saleText('person','Rehber',r.person,'list="guideOptions" required','ge-cost-wide')+saleDay(r.date)+saleNumber('amount','Tutar',r.amount,'required')+saleCode(r.currency)+salePay(r.payment)+note+'</div>'+foot('');
  const plan=row.source,common=plan?'':saleText('name',row.type==='shop'?'Mağaza adı':'Tur adı',r.name,(row.type==='tour'?'list="tourNames" ':'')+'required','ge-cost-wide')+saleDay(r.date)+saleNumber('people','Kişi sayısı',r.people,r.buyers?.length?'placeholder="'+r.buyers.length+'"':'','1');
  const money=row.type==='shop'?saleNumber('amount','Satış tutarı',r.amount)+saleNumber('rate','Komisyon %',r.rate,'max="100"')+saleNumber('commission','Komisyon tutarı',r.commission,'placeholder="'+(saleAmount({...row,record:{...r,commission:null}}).profit/100)+'"')
    :(plan?'':saleNumber('price','Satış fiyatı / kişi',r.price))+saleNumber('cost','Maliyet / kişi',r.cost)+saleNumber('fixedCost','Sabit maliyet',r.fixedCost)+saleNumber('cut','Banka kesintisi %',r.cut,'max="100"');
  const names=row.type==='tour'&&!plan?'<label class="field ge-cost-all">Satın alan misafirler · her satıra bir isim<textarea data-sale="buyers" rows="3">'+esc((r.buyers||[]).join('\n'))+'</textarea></label>':'';
  return (plan?'<p class="ge-cost-hint">Fiyat ve misafirler Opsiyonel satışlar sekmesinden gelir.</p>':'')+'<div class="ge-cost-grid">'+common+money+(plan?'':saleCode(r.currency))+salePay(r.payment)+note+names+'</div>'+foot((row.type==='tour'?saleTick('held','Parayı rehber aldı',r.held):'')+(r.source==='guide'?saleTick('checked','Kontrol edildi',r.checked):''));
}
function renderSales(){
  if(!$('saleList')||!saleSaved)return;
  const rows=saleRows(costPlan(),saleWork.sales);
  saleShown=[...rows.map(row=>({list:'sales',row,part:row.type})),...['fees','advances'].flatMap(list=>saleWork[list].map(record=>({list,row:{record},part:list})))];
  $('saleList').innerHTML=[['tour','Opsiyonel turlar','Tur satışı ekle'],['shop','Mağazalar','Mağaza satışı ekle'],['fees','Rehber ücretleri','Ücret ekle'],['advances','Rehber avansları','Avans ekle']].map(([part,title,add])=>{
    const cards=saleShown.map((item,index)=>({item,index})).filter(x=>x.item.part===part).map(({item,index})=>{
      const look=saleLook(item),key=item.row.record?.id||item.row.source.linkId;
      return '<details class="ge-cost" data-sale-row="'+index+'"'+(saleOpen.has(key)?' open':'')+'><summary><span class="ge-cost-name"><strong data-sale-name>'+esc(look.name)+'</strong><small>'+esc(look.small)+'</small>'+(look.fresh?'<em class="ge-sale-new">Rehberden yeni</em>':'')+'</span><small data-cost-formula>'+esc(look.formula)+'</small><b data-cost-sum data-state="'+look.state+'">'+esc(look.sum)+'</b></summary><div class="ge-cost-body">'+saleFields(item,index)+'</div></details>'}).join('');
    return '<section class="ge-cost-group"><div class="ge-sale-head"><h3>'+title+'</h3><button class="btn" type="button" data-sale-add="'+part+'">＋ '+add+'</button></div>'+(cards||'<div class="day-empty">Henüz kayıt yok.</div>')+'</section>'}).join('');
  saleRefresh();
}
function saleRefresh(){
  if(!saleSaved)return;
  const expenses=costSaved.revision===null?[]:costTotals(costRows(costPlan(),costWork),editing).totals,{totals,missing,open}=saleTotals(saleWork,saleGroup(),expenses);
  const box=(label,key,sign)=>{const found=totals.filter(t=>t[key]);return found.length?'<div class="ge-cost-total"><span>'+label+'</span>'+found.map(t=>'<b>'+esc(costText(sign?Math.abs(t[key]):t[key],t.currency))+'</b>').join('')+'</div>':''};
  const count=(label,n)=>n?'<div class="ge-cost-total"><span>'+label+'</span><b data-state="missing">'+n+'</b></div>':'';
  $('saleTotals').innerHTML=box('Opsiyonel tur satışları','tourSale')+box('Tur kârı','tourProfit')+box('Mağaza satışı','shopSale')+box('Mağaza komisyonu','commission')+count('Kontrol bekleyen',open)+count('Maliyeti veya komisyonu eksik',missing);
  const lines=[['Rehber ücreti','fees','+'],['Rehberin ödediği giderler','expenses','+'],['Verilen avans','advances','−'],['Rehberde kalan tur parası','held','−']];
  $('saleAccount').hidden=!totals.some(t=>lines.some(([,key])=>t[key]));
  $('saleAccount').innerHTML='<h3>Rehber hesabı</h3><div class="ge-sale-accounts">'+totals.filter(t=>lines.some(([,key])=>t[key])).map(t=>'<dl>'+lines.filter(([,key])=>t[key]).map(([label,key,sign])=>'<div><dt>'+label+'</dt><dd>'+sign+' '+esc(costText(t[key],t.currency))+'</dd></div>').join('')+'<div class="sum"><dt>'+(t.balance>0?'Rehbere ödenecek':t.balance<0?'Rehberden alınacak':'Hesap kapalı')+'</dt><dd>'+esc(costText(Math.abs(t.balance),t.currency))+'</dd></div></dl>').join('')+'</div><p class="ge-cost-hint">Birden fazla rehber varsa bu hesap hepsinin toplamıdır.</p>';
  document.querySelectorAll('[data-sale-row]').forEach(card=>{const look=saleLook(saleShown[card.dataset.saleRow]),out=card.querySelector('[data-cost-sum]');out.textContent=look.sum;out.dataset.state=look.state;card.querySelector('[data-cost-formula]').textContent=look.formula;card.querySelector('[data-sale-name]').textContent=look.name;const mark=card.querySelector('.ge-sale-new');if(mark)mark.hidden=!look.fresh});
  const badge=document.querySelector('[data-ops-tab="sales"] .ge-tab-count');if(badge)badge.textContent=saleShown.length;
}
function saleEdit(event){
  const input=event.target.closest('[data-sale]');if(!input)return;
  const item=saleShown[input.closest('[data-sale-row]').dataset.saleRow],field=input.dataset.sale;
  if(!item.row.record){const {source}=item.row;item.row.record={id:crypto.randomUUID(),type:'tour',link:source.linkId,name:source.name,currency:source.currency||'USD'};saleOpen.add(item.row.record.id);saleWork.sales.push(item.row.record)}
  item.row.record[field]=input.type==='checkbox'?input.checked:field==='buyers'?input.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean):input.type==='number'?input.value===''?null:Number(input.value):input.value;
  saleRefresh();saleMark();
}
async function saveSales(){
  if(!editing||!salesDirty||geSaving)return;
  const bad=$('saleList').querySelector(':invalid');if(bad){bad.closest('details').open=true;bad.reportValidity();return}
  const set={},remove={};
  for(const list of saleLists){const old=new Map(saleSaved[list].map(x=>[x.id,x])),now=new Set(saleWork[list].map(x=>x.id));set[list]=saleWork[list].filter(x=>JSON.stringify(old.get(x.id))!==JSON.stringify(x));remove[list]=saleSaved[list].filter(x=>!now.has(x.id)).map(({id,rev})=>({id,rev}))}
  geSetSaving(true);$('saleMessage').className='message';$('saleMessage').textContent='Satışlar kaydediliyor…';
  try{const data=await api('/api/group-sales?group='+editing.id,{method:'PUT',body:JSON.stringify({set,remove})});saleSaved=saleCopy(data);saleWork=saleCopy(data);saleMark(false);renderSales();toast('Satışlar kaydedildi.')}
  catch(error){$('saleMessage').className='message error';$('saleMessage').textContent=error.message}finally{geSetSaving(false)}
}
function saleAdd(part){
  const id=crypto.randomUUID(),currency=part==='fees'||part==='advances'?saleWork.fees.at(-1)?.currency||costCurrency():saleCurrency(),today=new Date().toLocaleDateString('sv-SE'),date=today>=editing.arrival&&today<=editing.departure?today:editing.arrival;
  if(part==='fees')saleWork.fees.push({id,person:salePerson(),service:'',language:'',days:null,rate:null,currency});
  else if(part==='advances')saleWork.advances.push({id,person:salePerson(),date,amount:null,currency,payment:'cash'});
  else saleWork.sales.push({id,type:part,name:'',date,people:null,currency,payment:part==='tour'?'cash':''});
  saleOpen.add(id);renderSales();saleMark();
  const card=document.querySelector('[data-sale-row="'+saleShown.findIndex(x=>x.row.record?.id===id)+'"]');card?.scrollIntoView({block:'center'});card?.querySelector('[data-sale="'+(part==='advances'?'amount':part==='fees'?'rate':'name')+'"]')?.focus({preventScroll:true});
}
function initSales(){
  const panel=document.querySelector('[data-ops-panel="sales"]');$('saveSales').onclick=saveSales;
  panel.addEventListener('input',saleEdit);panel.addEventListener('change',saleEdit);
  panel.addEventListener('toggle',event=>{const card=event.target.closest?.('[data-sale-row]');if(!card?.isConnected)return;const {row}=saleShown[card.dataset.saleRow],key=row.record?.id||row.source.linkId;if(card.open)saleOpen.add(key);else saleOpen.delete(key)},true);
  panel.addEventListener('click',event=>{
    const add=event.target.closest('[data-sale-add]'),remove=event.target.closest('[data-sale-remove]');
    if(add&&saleSaved)saleAdd(add.dataset.saleAdd);
    if(remove){const {list,row}=saleShown[remove.dataset.saleRemove];saleWork[list]=saleWork[list].filter(x=>x!==row.record);renderSales();saleMark()}
  });
}
initSales();
