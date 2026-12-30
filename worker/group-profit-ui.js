// The "Profit and loss" tab of the group form. The result follows unsaved costs and sales at once; only the quotation is saved here.
let profitSaved=null,profitWork=null,profitDirty=false,profitFor=0;
function profitMark(changed=true){
  profitDirty=changed;$('saveProfit').hidden=!changed;$('profitMessage').className='message';$('profitMessage').textContent=changed?'Kotasyon değişti · kaydedilmedi':profitSaved?.quote?'Kotasyon kayıtlı':'';
}
async function profitLoad(){
  const id=editing?.id||0;if(profitDirty&&profitFor===id)return;
  if(profitFor!==id){profitFor=id;profitSaved=profitWork=null;profitMark(false)}
  if(!id)return;
  if(!profitSaved)$('profitBody').innerHTML='<div class="ops-empty">Kâr ve zarar yükleniyor…</div>';
  try{
    const data=await api('/api/group-profit?group='+id);if(profitFor!==id||profitDirty)return;
    profitSaved=data;profitWork=structuredClone(data.quote)||{currency:data.result.currency};profitMark(false);renderProfit();
  }catch(error){if(profitFor===id&&!profitDirty){$('profitMessage').className='message error';$('profitMessage').textContent=error.message;if(!profitSaved)$('profitBody').innerHTML='<div class="ops-empty">Kâr ve zarar açılamadı. Sayfayı yenileyip tekrar dene.</div>'}}
}
const profitReady=()=>profitSaved&&saleSaved&&costSaved.revision!==null;
const profitInput=()=>({group:saleGroup(),lines:costWork,book:saleWork,quote:profitWork});
const profitNumber=(field,label,value,more='',step='0.01')=>'<label class="field">'+esc(label)+'<input data-profit="'+field+'" type="number" inputmode="decimal" min="0" step="'+step+'" value="'+esc(value??'')+'" '+more+'></label>';
function renderProfit(){
  if(!$('profitBody')||!profitReady())return;
  const q=profitWork,codes=[...new Set([q.currency,...rotaChoices(rotaCatalog(),'currencies').map(([id])=>id)].filter(Boolean))],v=profitView(profitInput()),linked=q.projectId&&!profitSaved.projects.some(p=>p.id===q.projectId)?[{id:q.projectId,name:'Silinmiş kotasyon işi'}]:[];
  const planCell=row=>row.side==='expense'?'<input data-profit="costs.'+row.key+'" aria-label="'+esc(row.label)+' · plan" type="number" inputmode="decimal" min="0" step="0.01" value="'+esc(q.costs?.[row.key]??'')+'">':['optional','shop'].includes(row.key)?'<input data-profit="'+row.key+'" aria-label="'+esc(row.label)+' · plan" type="number" inputmode="decimal" min="0" step="0.01" value="'+esc(q[row.key]??'')+'">':'<span data-profit-plan></span>';
  const line=row=>'<tr data-profit-row="'+row.key+'"><th scope="row">'+esc(row.label)+'<small data-profit-parts></small></th><td>'+planCell(row)+'</td><td data-profit-actual></td><td data-profit-diff></td></tr>',sum=(key,label)=>'<tr class="sum" data-profit-sum="'+key+'"><th scope="row">'+label+'</th><td></td><td></td><td></td></tr>';
  $('profitBody').innerHTML='<div class="ge-cost-totals" id="profitTotals"></div><div id="profitWarn"></div>'
    +'<section class="ge-cost-group"><h3>Kotasyon</h3><div class="ge-cost-grid"><label class="field">Kotasyon no<input data-profit="ref" maxlength="100" value="'+esc(q.ref||'')+'"></label>'
    +(profitSaved.projects.length||linked.length?'<label class="field ge-cost-wide">İş Takibi’ndeki kotasyon<select data-profit="projectId"><option value="">Bağlı değil</option>'+[...linked,...profitSaved.projects].map(p=>'<option value="'+esc(p.id)+'"'+(p.id===q.projectId?' selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label>':'')
    +'<label class="field">Kotasyon tarihi<input data-profit="date" type="date" value="'+esc(q.date||'')+'"></label><label class="field">Döviz<select data-profit="currency">'+codes.map(code=>'<option'+(code===q.currency?' selected':'')+'>'+esc(code)+'</option>').join('')+'</select></label>'
    +profitNumber('price','Kişi başı satış',q.price)+profitNumber('pax','Kotasyondaki PAX',q.pax,'placeholder="'+(editing.pax??'')+'"','1')+profitNumber('free','Ücretsiz kişi',q.free,'placeholder="0"','1')+profitNumber('single','Tek kişilik oda farkı',q.single)+profitNumber('singles','Tek kişilik oda sayısı',q.singles,'placeholder="0"','1')
    +'<div id="profitRates"></div><label class="field ge-cost-wide">Not<input data-profit="note" maxlength="500" value="'+esc(q.note||'')+'"></label></div></section>'
    +'<section class="ge-cost-group"><div class="ge-sale-head"><h3>Plan ve gerçek</h3><button class="btn" type="button" id="profitFreeze">Şimdiki maliyetleri plan yap</button></div><div class="ge-profit-wrap" role="region" aria-label="Plan ve gerçek" tabindex="0"><table class="ge-profit"><thead><tr><th scope="col">Kalem</th><th scope="col">Plan</th><th scope="col">Gerçek</th><th scope="col">Fark</th></tr></thead><tbody>'
    +v.rows.filter(r=>r.side==='income').map(line).join('')+sum('income','Toplam gelir')+v.rows.filter(r=>r.side==='expense').map(line).join('')+sum('expense','Toplam gider')+sum('profit','Kâr')+'</tbody></table></div><p class="ge-cost-hint" id="profitHint"></p></section>'
    +(profitSaved.finance.length?'<section class="ge-cost-group"><h3>Finans kayıtlarıyla kontrol</h3><p class="ge-cost-hint">Grup Finansı’na girilen gerçekleşen kayıtlar. Yukarıdaki hesaba eklenmez.</p><div class="ge-sale-accounts">'+profitSaved.finance.map(t=>{const show=n=>esc(geMoney(n/10**t.digits)+' '+t.currency);return '<dl><div><dt>Gelir</dt><dd>'+show(t.income)+'</dd></div><div><dt>Gider</dt><dd>'+show(t.out)+'</dd></div><div class="sum"><dt>Net</dt><dd>'+show(t.income-t.out)+'</dd></div></dl>'}).join('')+'</div></section>':'');
  profitRates(v);profitRefresh();
}
// One field for each foreign currency that is really used.
function profitRates(v=profitView(profitInput())){
  const base=profitWork.currency,codes=[...new Set(v.rows.flatMap(row=>row.parts.map(([code])=>code)))].filter(code=>code!==base).sort(),box=$('profitRates');
  if(box.dataset.codes===base+codes.join())return;
  box.dataset.codes=base+codes.join();
  box.innerHTML=codes.map(code=>'<label class="field">1 '+esc(code)+' = ? '+esc(base)+'<input data-profit="rates.'+esc(code)+'" type="number" inputmode="decimal" min="0.000001" step="0.000001" value="'+esc(profitWork.rates?.[code]??'')+'"></label>').join('');
}
function profitRefresh(){
  if(!profitReady()||!$('profitTotals'))return;
  const v=profitView(profitInput()),text=n=>n==null?'—':costText(n,v.currency),percent=n=>n==null?'—':'%'+n.toLocaleString('tr-TR',{maximumFractionDigits:1});
  const card=(label,actual,plan,state='')=>'<div class="ge-cost-total"><span>'+label+'</span><b data-state="'+state+'">'+esc(actual)+'</b>'+(plan==null?'':'<span>Plan: '+esc(plan)+'</span>')+'</div>',p=v.plan,a=v.actual;
  $('profitTotals').innerHTML=card('Gelir',text(a.income),p&&text(p.income))+card('Gider',text(a.expense),p&&text(p.expense))+card(a.profit<0?'Zarar':'Kâr',text(Math.abs(a.profit)),p&&text(p.profit),a.profit<0?'bad':'good')+card('Kâr oranı',percent(a.margin),p&&percent(p.margin))+card('Kişi başı kâr',text(a.perGuest),p&&text(p.perGuest));
  const warn=[v.unrated.length&&'Kuru eksik: '+v.unrated.join(', '),v.missing&&'Fiyatı veya maliyeti eksik kayıt: '+v.missing,v.open&&'Kontrol bekleyen satış: '+v.open].filter(Boolean);
  $('profitWarn').innerHTML=warn.length?'<div class="ge-profit-warn"><b>Sonuç henüz kesin değil</b>'+warn.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>':'';
  // More income is good, more cost is not.
  const diff=(cell,plan,actual,side)=>{const gap=plan==null?null:actual-plan;cell.textContent=gap==null?'—':(gap>0?'+':gap<0?'−':'')+geMoney(Math.abs(gap)/100);cell.dataset.state=!gap?'':gap>0===(side!=='expense')?'good':'bad'};
  for(const row of v.rows){
    const tr=document.querySelector('[data-profit-row="'+row.key+'"]'),plan=tr.querySelector('[data-profit-plan]');if(plan)plan.textContent=row.plan==null?'—':geMoney(row.plan/100);
    tr.querySelector('[data-profit-actual]').textContent=geMoney(row.actual/100);diff(tr.querySelector('[data-profit-diff]'),row.plan,row.actual,row.side);
    tr.querySelector('[data-profit-parts]').textContent=row.parts.filter(([code])=>code!==v.currency).map(([code,n])=>costText(n,code)).join(' + ');
  }
  for(const key of ['income','expense','profit']){const cells=document.querySelector('[data-profit-sum="'+key+'"]').querySelectorAll('td');cells[0].textContent=p?geMoney(p[key]/100):'—';cells[1].textContent=geMoney(a[key]/100);diff(cells[2],p?p[key]:null,a[key],key)}
  $('profitHint').textContent=(v.fromQuote?'Tur satışı, kişi başı satış fiyatının gerçek PAX ile çarpımıdır.':'Kişi başı satış girilmedi. Tur satışı, Maliyetler sekmesindeki satış fiyatlarından geliyor.');
  const badge=document.querySelector('[data-ops-tab="profit"] .ge-tab-count');if(badge)badge.hidden=true;
  profitRates(v);
}
function profitEdit(event){
  const input=event.target.closest('[data-profit]');if(!input)return;
  const [field,key]=input.dataset.profit.split('.'),value=input.type==='number'?input.value===''?null:Number(input.value):input.value;
  if(field==='currency'){if(event.type!=='change'||value===profitWork.currency)return;profitWork.currency=value;delete profitWork.rates;renderProfit()}
  else{if(key)profitWork[field]={...profitWork[field],[key]:value};else profitWork[field]=value;profitRefresh()}
  profitMark();
}
async function saveProfit(){
  if(!editing||!profitDirty||geSaving)return;
  const bad=$('profitBody').querySelector(':invalid');if(bad){bad.reportValidity();return}
  geSetSaving(true);$('profitMessage').className='message';$('profitMessage').textContent='Kotasyon kaydediliyor…';
  try{profitSaved=await api('/api/group-profit?group='+editing.id,{method:'PUT',body:JSON.stringify({revision:profitSaved.revision,quote:profitWork})});profitWork=structuredClone(profitSaved.quote);profitMark(false);renderProfit();toast('Kotasyon kaydedildi.')}
  catch(error){$('profitMessage').className='message error';$('profitMessage').textContent=error.message}finally{geSetSaving(false)}
}
async function profitFreezeNow(){
  const costs=profitFreeze(profitInput());
  if(!costs)return toast('Önce eksik kurları gir.');
  if(Object.keys(profitWork.costs||{}).length&&!await askConfirm('Şimdiki maliyetleri plan yap','Plan sütunundaki giderlerin yerine bugünkü maliyetler yazılır.','Plan yap'))return;
  profitWork.costs=costs;renderProfit();profitMark();
}
function profitExcel(){
  if(!profitReady())return;
  const say=text=>globalThis.rotaTranslate?.(text)??text,project=profitSaved.projects.find(p=>p.id===profitWork.projectId)?.name||'';
  const url=URL.createObjectURL(tiSimpleWorkbook(profitSheets({...profitInput(),finance:profitSaved.finance,project},say))),a=document.createElement('a');
  a.href=url;a.download='Rota-'+say('Kar-Zarar')+'-'+String(editing.name).replace(/[^\p{L}\p{N}_-]+/gu,'-')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function initProfit(){
  const panel=document.querySelector('[data-ops-panel="profit"]');$('saveProfit').onclick=saveProfit;$('profitExcel').onclick=profitExcel;
  panel.addEventListener('input',profitEdit);panel.addEventListener('change',profitEdit);
  panel.addEventListener('click',event=>{if(event.target.closest('#profitFreeze'))profitFreezeNow()});
}
initProfit();
