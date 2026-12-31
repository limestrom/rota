// What the vouchers, the guide file, the advance form and the programme are made from. Only what these papers print leaves the server:
// the amount of a cost is sent only when the guide pays it.
async function docTrip(env,group,identity){
  const plan=group.operationalPlan||{},list=name=>(Array.isArray(plan[name])?plan[name]:[]).filter(row=>row&&typeof row==='object'),pick=(row,keys)=>Object.fromEntries(keys.filter(key=>row[key]!=null&&row[key]!=='').map(key=>[key,row[key]]));
  const costs=await env.BUCKET.get('rota-costs-v1/'+group.id+'.json'),lines=costs?JSON.parse(await costs.text()).lines:demoOnly(env,()=>demoCosts(group),[]),{book}=await saleRead(env,group);
  const meals=bookingView({...group,status:''},(await bookingRead(env)).items,checkNow()).filter(row=>row.kind==='restaurant'&&row.state==='confirmed'&&row.ref&&row.todo!=='gone');
  const mealRef=d=>d.type==='Restoran'?meals.find(m=>m.date===d.date&&bookingSame(m.name)===bookingSame(d.title)&&m.meal===(d.meal||'Öğle yemeği'))?.ref:'';
  const key=(...parts)=>parts.map(x=>String(x||'').trim().toLocaleLowerCase('tr-TR')).join('|').slice(0,420);
  const pays=costRows(plan,lines).filter(row=>row.line&&!row.lost&&!row.source?.cancelled&&(row.line.guidePays||row.line.payment==='account')).map(row=>{
    const a=costAmount(row,group),name=row.source?.name||row.line.item,date=row.source?.date||row.line.date||'',guide=!!row.line.guidePays;
    return {kind:row.kind,key:key(name,date,row.source?.meal),name,date,units:a.units,pay:guide?'guide':'account',...(guide?{cents:a.cost,currency:row.line.currency,missing:a.missing}:{})};
  });
  return {...pick(group,['name','displayName','agency','arrival','departure','pax','actualPax','vehicle','language']),pax:group.pax??0,rooms:group.rooms||{},guide:docText(group.guides??group.guide,500),office:identity.agencyName||'Rota',
    hotels:list('hotels').map(h=>pick(h,['hotel','city','checkIn','checkOut','board','confirmation','status','pax','rooms'])),flights:list('flights').map(f=>pick(f,['kind','date','flight','time','otherTime','from','to','pnr','greeter'])),
    days:list('days').map(d=>pick({...d,ref:mealRef(d)},['date','time','type','meal','title','location','menu','note','pax','ref'])),optional:list('optionalTours').filter(o=>o.name).map(o=>({name:o.name,date:o.date||'',guests:o.purchasers||[]})),
    pays,advances:book.advances.map(a=>({person:a.person,date:a.date||'',payment:a.payment||'',note:a.note||'',cents:Math.round(a.amount*100),currency:a.currency}))};
}
async function documentsRequest(request,env,url,user,identity){
  if(!['owner','operator'].includes(identity?.role))return teamReply({error:teamNoAccess},403);
  if(!['GET','PUT'].includes(request.method))return teamReply({error:'İşlem desteklenmiyor.'},405);
  if(request.method==='PUT'&&request.headers.get('Origin')!==url.origin)return teamReply({error:'İstek doğrulanamadı.'},403);
  try{
    const shared=await loadSharedState(env),groups=shared.groups.filter(g=>!g.sheetInactive&&Number.isSafeInteger(g.id)&&g.id>0);
    if(request.method==='GET'&&!url.searchParams.has('group'))return teamReply({groups:teamGroups(shared)});
    const id=url.searchParams.get('group');
    if(!/^[1-9]\d{0,14}$/.test(id??''))return teamReply({error:'Geçerli grup seç.'},400);
    const group=groups.find(g=>g.id===Number(id));
    if(!group)return teamReply({error:'Grup bulunamadı.'},404);
    const shaped=docGroup(group);
    const key='rota-documents-v1/'+group.id+'.json',object=await env.BUCKET.get(key),revision=object?.etag||'';
    const sample=()=>demoOnly(env,()=>({form:demoDocuments(group)}),{form:{}}),trip=await docTrip(env,group,identity);
    if(request.method==='GET'){
      const stored=object?JSON.parse(await object.text()):null;
      const form=docForm(stored?.form??sample().form);
      if(!form)throw Error('Invalid group document store');
      return teamReply({group:shaped,trip,form,revision,updatedAt:stored?.updatedAt??'',updatedBy:stored?.updatedBy??''});
    }
    const raw=await request.text();
    if(raw.length>300000)return teamReply({error:'Belge kaydı çok büyük.'},413);
    let body;try{body=JSON.parse(raw);}catch{return teamReply({error:'Geçersiz belge kaydı.'},400);}
    if(typeof body?.revision!=='string'||body.revision!==revision)return teamReply({error:'Bu grup başka bir sekmede değişti. Yenileyip kontrol et.'},409);
    const form=docForm(body.form);
    if(!form)return teamReply({error:'Misafir adı, oda tipi, alan sınırları ve iletim tarihini kontrol et.'},400);
    const stored={form,updatedAt:new Date().toISOString(),updatedBy:docText(user.displayName,150)};
    const saved=await env.BUCKET.put(key,JSON.stringify(stored),{start:demoStart(env,sample),onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'}});
    if(!saved)return teamReply({error:'Bu grup başka bir sekmede değişti. Yenileyip kontrol et.'},409);
    return teamReply({group:shaped,trip,...stored,revision:saved.etag});
  }catch{return teamReply({error:'Grup belgeleri şu anda okunamıyor.'},503);}
}
