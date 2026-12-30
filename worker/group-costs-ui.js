// The Costs tab of the group form. It has its own record and its own save button.
let costSaved={lines:[],revision:null},costWork=[],costContractList=[],costDirty=false,costFor=0;
const costOpen=new Set();
const costText=(cents,currency)=>geMoney(cents/100)+' '+currency;
const costOptions=(names,value,empty)=>(empty==null?'':'<option value="">'+esc(empty)+'</option>')+Object.entries(names).map(([key,name])=>'<option value="'+esc(key)+'"'+(key===value?' selected':'')+'>'+esc(name)+'</option>').join('');
function costMark(dirtyNow=true){
  costDirty=dirtyNow;$('saveCosts').hidden=!dirtyNow;$('costMessage').className='message';$('costMessage').textContent=dirtyNow?'Maliyetler değişti · kaydedilmedi':costSaved.revision===null?'':'Maliyetler kayıtlı';
}
async function costLoad(){
  const id=editing?.id||0;costFor=id;costSaved={lines:[],revision:null};costWork=[];costOpen.clear();costMark(false);
  if(!id)return;
  $('costList').innerHTML='<div class="ops-empty">Maliyetler yükleniyor…</div>';
  try{
    const data=await api('/api/group-costs?group='+id);
    if(costFor!==id||costDirty)return;
    costSaved={lines:data.lines,revision:data.revision};costWork=structuredClone(data.lines);costMark(false);renderCosts();saleRefresh();renderProfit();
  }catch(error){if(costFor===id){$('costMessage').className='message error';$('costMessage').textContent=error.message;$('costList').innerHTML='<div class="ops-empty">Maliyetler açılamadı. Sayfayı yenileyip tekrar dene.</div>'}}
}
const costPlan=()=>planDirty?collectOperationalPlan():operationPlan;
let costShown=[];
function costTitle(row){
  const {source,line,kind}=row,name=source?.name||line?.item||line?.ref?.name||costKinds[kind],date=source?.date||line?.date||line?.ref?.date||'';
  return {name,small:[date?dateText(date):'',source?.meal,source?.type].filter(Boolean).join(' · ')};
}
function costSummary(row){
  const a=costAmount(row,editing),currency=row.line?.currency||'';
  if(row.lost)return {text:'Planda bulunamadı',state:'lost'};
  if(row.source?.cancelled)return {text:a.penalty?'Ceza · '+costText(a.cost,currency):'İptal',state:''};
  if(a.missing)return {text:'Fiyat eksik',state:'missing'};
  return {text:costText(a.cost,currency),state:''};
}
function costFormula(row){
  const a=costAmount(row,editing),line=row.line||{},basis=line.basis||'person';
  if(row.lost||row.source?.cancelled)return '';
  if(row.kind==='hotel'&&row.source)return a.units?a.times+' gece · '+a.units+' oda':'Oda sayısı girilmedi. Oteller sekmesinden ekle.';
  if(basis==='person')return a.units+' kişi';
  return {personNight:a.units+' kişi · '+a.times+' gece',personDay:a.units+' kişi · '+a.times+' gün',night:a.times+' gece',day:a.times+' gün',once:a.times+' kez'}[basis];
}
const costInput=(field,label,value,more='',cls='')=>'<label class="field '+cls+'">'+esc(label)+'<input data-cost="'+field+'" type="number" inputmode="decimal" min="0" step="'+(/^(count|times|free)$/.test(field)?1:.01)+'" value="'+esc(value??'')+'" '+more+'></label>';
function costFields(row,index){
  const line=row.line||{},a=costAmount(row,editing),hotel=row.kind==='hotel'&&row.source,own=!row.source,basis=line.basis||'person',perPerson=basis.startsWith('person');
  const codes=[...new Set([line.currency,...rotaChoices(rotaCatalog(),'currencies').map(([id])=>id)].filter(Boolean))],currency=line.currency||costCurrency();
  const contracts=costContracts(costContractList,row.source),known=line.contractId&&costContractList.find(c=>c.id===line.contractId),list=known&&!contracts.includes(known)?[known,...contracts]:contracts;
  const label=c=>[c.name,c.kind==='hotel'?c.roomType:c.menuName,c.kind==='hotel'?c.board:c.meal].filter(Boolean).join(' · ');
  const contract=row.source&&['hotel','restaurant'].includes(row.kind)?'<div class="ge-cost-contract"><label class="field">Kontrat<select data-cost="contractId"><option value="">'+(list.length?'Kontrat seçilmedi':'Bu tarihte geçerli kontrat yok')+'</option>'+list.map(c=>'<option value="'+esc(c.id)+'"'+(c.id===line.contractId?' selected':'')+'>'+esc(label(c))+'</option>').join('')+'</select></label>'+(known?'<a class="btn" target="_blank" rel="noopener" href="/kontratlar?duzenle='+encodeURIComponent(known.id)+'">Kontratı aç</a>':'')+'</div>':'';
  if(row.lost)return '<p class="ge-cost-hint">Bu fiyatın bağlı olduğu kayıt planda silinmiş veya adı değişmiş. Tutar toplama katılmıyor. Gerekmiyorsa sil.</p><div class="ge-cost-foot"><button class="btn danger" type="button" data-cost-remove="'+index+'">Fiyatı sil</button></div>';
  const cancelled=row.source?.cancelled;
  const prices=cancelled?'':hotel?(a.types.length?'<div class="ge-cost-rooms"><span></span><span>Alış / gece</span><span>Satış / gece</span>'+a.types.map(key=>'<b>'+costRoomNames[key]+' × '+a.rooms[key]+'</b><input aria-label="'+costRoomNames[key]+' alış" data-cost="rates.'+key+'" type="number" inputmode="decimal" min="0" step="0.01" value="'+esc(line.rates?.[key]??'')+'"><input aria-label="'+costRoomNames[key]+' satış" data-cost="saleRates.'+key+'" type="number" inputmode="decimal" min="0" step="0.01" value="'+esc(line.saleRates?.[key]??'')+'">').join('')+'</div>':'<p class="ge-cost-hint">Oda sayısı girilmedi. Oteller sekmesinden ekle.</p>')
    :costInput('price','Alış fiyatı',line.price)+costInput('sale','Satış fiyatı',line.sale);
  const amounts=cancelled?'':hotel?costInput('times','Gece',line.times,'placeholder="'+row.source.nights+'"')+costInput('free','Ücretsiz oda',line.free,'placeholder="0"')+(a.types.length?'<label class="field">Ücretsiz oda tipi<select data-cost="freeRoom">'+costOptions(Object.fromEntries(a.types.map(key=>[key,costRoomNames[key]])),a.freeRoom)+'</select></label>':'')
    :(perPerson?costInput('count','Kişi sayısı',line.count,'placeholder="'+a.auto+'"')+costInput('free','Ücretsiz kişi',line.free,'placeholder="0"'):'')+(own&&basis!=='person'?costInput('times',basis==='once'?'Adet':/night/i.test(basis)?'Gece':'Gün',line.times,'placeholder="'+costAmount({...row,line:{...line,times:undefined}},editing).times+'"'):'');
  return '<div class="ge-cost-grid">'+(own?'<label class="field ge-cost-wide">Açıklama<input data-cost="item" maxlength="180" value="'+esc(line.item||'')+'"></label><label class="field">Tarih<input data-cost="date" type="date" value="'+esc(line.date||'')+'"></label><label class="field">Hesaplama<select data-cost="basis">'+costOptions(costBases,basis)+'</select></label>':'')
    +prices+'<label class="field">Döviz<select data-cost="currency">'+codes.map(code=>'<option'+(code===currency?' selected':'')+'>'+esc(code)+'</option>').join('')+'</select></label>'+amounts
    +'<label class="field">Ödeme şekli<select data-cost="payment">'+costOptions(costPayments,line.payment,'Seçilmedi')+'</select></label>'+(row.kind==='hotel'||line.penalty!=null||row.kind==='restaurant'||row.kind==='flight'?costInput('penalty','Ceza tutarı',line.penalty,'placeholder="0"'):'')
    +'<label class="field ge-cost-wide">Not<input data-cost="note" maxlength="500" value="'+esc(line.note||'')+'"></label></div>'+contract
    +'<div class="ge-cost-foot"><label class="ge-check"><input type="checkbox" data-cost="guidePays"'+(line.guidePays?' checked':'')+'> Rehber öder</label>'+(row.line?'<button class="btn danger" type="button" data-cost-remove="'+index+'">'+(own?'Sil':'Fiyatı sil')+'</button>':'')+'</div>';
}
const costCurrency=()=>costWork.at(-1)?.currency||globalThis.rotaPrefs?.get('contractCurrency')||'EUR';
const costRowKey=row=>row.line?.id||[row.kind,row.source.name,row.source.date,row.source.meal,row.source.flight].join('|');
function renderCosts(){
  if(!$('costList')||costSaved.revision===null)return;
  costShown=costRows(costPlan(),costWork);
  const order=Object.keys(costKinds);
  $('costList').innerHTML=order.map(kind=>{
    const rows=costShown.map((row,index)=>({row,index})).filter(x=>x.row.kind===kind);if(!rows.length)return '';
    return '<section class="ge-cost-group"><h3>'+esc(costKinds[kind])+'</h3>'+rows.map(({row,index})=>{
      const title=costTitle(row),sum=costSummary(row);
      return '<details class="ge-cost" data-cost-row="'+index+'"'+(costOpen.has(costRowKey(row))?' open':'')+'><summary><span class="ge-cost-name"><strong>'+esc(title.name)+'</strong><small>'+esc(title.small)+'</small></span><small data-cost-formula>'+esc(costFormula(row))+'</small><b data-cost-sum data-state="'+sum.state+'">'+esc(sum.text)+'</b></summary><div class="ge-cost-body">'+costFields(row,index)+'</div></details>'}).join('')+'</section>'}).join('')||'<div class="ops-empty">Plana otel, restoran, müze veya uçuş ekleyince burada fiyatını girebilirsin.</div>';
  costRefresh();
}
function costRefresh(){
  const {totals,missing,lost}=costTotals(costShown,editing),line=(label,key)=>{const found=totals.filter(t=>t[key]);return found.length?'<div class="ge-cost-total"><span>'+label+'</span>'+found.map(t=>'<b>'+esc(costText(t[key],t.currency))+'</b>').join('')+'</div>':''};
  $('costTotals').innerHTML=(line('Toplam maliyet','cost')||'<div class="ge-cost-total"><span>Toplam maliyet</span><b>—</b></div>')+line('Toplam satış','sale')+line('Rehberin ödeyeceği','guide')+line('Cezalar','penalty')+(missing?'<div class="ge-cost-total"><span>Fiyatı eksik</span><b data-state="missing">'+missing+'</b></div>':'')+(lost?'<div class="ge-cost-total"><span>Planda bulunamayan</span><b data-state="missing">'+lost+'</b></div>':'');
  $('costFill').hidden=!costFillable().length;
  document.querySelectorAll('[data-cost-row]').forEach(card=>{const row=costShown[card.dataset.costRow],sum=costSummary(row),out=card.querySelector('[data-cost-sum]');out.textContent=sum.text;out.dataset.state=sum.state;card.querySelector('[data-cost-formula]').textContent=costFormula(row)});
  const badge=document.querySelector('[data-ops-tab="costs"] .ge-tab-count');if(badge)badge.textContent=costShown.length;
}
// Records without any price that have exactly one valid contract.
function costFillable(){
  return costShown.filter(row=>row.source&&!row.source.cancelled&&row.line?.price==null&&!row.line?.rates&&costContracts(costContractList,row.source).length===1);
}
function costEnsure(row){
  if(!row.line){const open=costOpen.delete(costRowKey(row));row.line={id:crypto.randomUUID(),kind:row.kind,ref:costRef(row.source),currency:costCurrency()};costWork.push(row.line);if(open)costOpen.add(row.line.id)}
  return row.line;
}
function costEdit(event){
  const input=event.target.closest('[data-cost]');if(!input)return;
  const row=costShown[input.closest('[data-cost-row]').dataset.costRow],line=costEnsure(row),[field,room]=input.dataset.cost.split('.');
  const value=input.type==='checkbox'?input.checked:input.type==='number'?input.value===''?null:Number(input.value):input.value;
  if(room)line[field]={...line[field],[room]:value};else line[field]=value;
  if(field==='contractId'){const found=costContractList.find(c=>c.id===value);if(found)Object.assign(line,costFromContract(line,found))}
  // Fields that change which other fields are shown draw the row again; typing never does.
  if(event.type==='change'&&['contractId','basis'].includes(field)){if(field==='basis')line.times=null;renderCosts()}
  else costRefresh();
  costMark();
}
async function saveCosts(){
  if(!editing||!costDirty||geSaving)return;
  const bad=$('costList').querySelector(':invalid');if(bad){bad.closest('details').open=true;bad.reportValidity();return}
  const lines=costShown.filter(row=>row.line).map(({line,source})=>source?{...line,ref:costRef(source)}:line).filter(line=>line.ref||String(line.item||'').trim());
  if(costShown.some(row=>row.line&&!row.source&&!row.lost&&!String(row.line.item||'').trim())){$('costMessage').className='message error';$('costMessage').textContent='Açıklaması boş olan gideri doldur veya sil.';return}
  geSetSaving(true);$('costMessage').className='message';$('costMessage').textContent='Maliyetler kaydediliyor…';
  try{const data=await api('/api/group-costs?group='+editing.id,{method:'PUT',body:JSON.stringify({revision:costSaved.revision,lines})});costSaved={lines:data.lines,revision:data.revision};costWork=structuredClone(data.lines);costMark(false);renderCosts();toast('Maliyetler kaydedildi.')}
  catch(error){$('costMessage').className='message error';$('costMessage').textContent=error.message}finally{geSetSaving(false)}
}
function costAdd(kind){
  const basis={museum:'person',citytax:'personNight',tips:'personDay',water:'personDay',parking:'day',other:'once'}[kind],line={id:crypto.randomUUID(),kind,item:kind==='museum'||kind==='other'?'':costKinds[kind],basis,currency:costCurrency()};
  costWork.push(line);costOpen.add(line.id);renderCosts();costMark();
  const card=document.querySelector('[data-cost-row="'+costShown.findIndex(row=>row.line===line)+'"]');card?.scrollIntoView({block:'center'});card?.querySelector('[data-cost="'+(line.item?'price':'item')+'"]')?.focus({preventScroll:true});
}
function initCosts(){
  const panel=document.querySelector('[data-ops-panel="costs"]');
  panel.addEventListener('input',costEdit);panel.addEventListener('change',costEdit);$('saveCosts').onclick=saveCosts;
  panel.addEventListener('toggle',event=>{const card=event.target.closest?.('[data-cost-row]');if(!card?.isConnected)return;const key=costRowKey(costShown[card.dataset.costRow]);if(card.open)costOpen.add(key);else costOpen.delete(key)},true);
  panel.addEventListener('click',event=>{
    const add=event.target.closest('[data-cost-add]'),remove=event.target.closest('[data-cost-remove]');
    if(add&&costSaved.revision!==null)costAdd(add.dataset.costAdd);
    if(remove){const line=costShown[remove.dataset.costRemove].line;costWork=costWork.filter(x=>x!==line);renderCosts();costMark()}
  });
  $('costFill').onclick=()=>{const rows=costFillable();for(const row of rows)Object.assign(costEnsure(row),costFromContract(costEnsure(row),costContracts(costContractList,row.source)[0]));renderCosts();costMark();toast(rows.length+' kaydın fiyatı kontrattan geldi. Kaydetmeyi unutma.')};
}
initCosts();
