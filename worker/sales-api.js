const saleKey=id=>'rota-sales-v1/'+id+'.json',SALE_OPEN_KEY='rota-sales-open-v1.json',SALE_LIMIT=500;
const saleEmpty=()=>({sales:[],fees:[],advances:[]});
async function saleRead(env,group){
  const object=await env.BUCKET.get(saleKey(group.id)),sample=()=>({groupName:group.name,...demoSales(group)});
  const book=object?JSON.parse(await object.text()):demoOnly(env,sample,saleEmpty());
  if(!saleLists.every(list=>Array.isArray(book[list])))throw Error('Invalid sales store');
  return {object,book,sample};
}
const saleWrite=(env,group,{object,sample},book)=>env.BUCKET.put(saleKey(group.id),JSON.stringify({groupName:group.name,...Object.fromEntries(saleLists.map(list=>[list,book[list]]))}),{start:demoStart(env,sample),onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'}});
// Groups that may have a guide's sale nobody has looked at yet. The sales themselves are always read from the group's own record.
async function saleOpenIds(env){
  const object=await env.BUCKET.get(SALE_OPEN_KEY);
  return {object,ids:object?JSON.parse(await object.text()).groups:demoOnly(env,()=>[7],[])};
}
async function saleOpenMark(env,id,open){
  for(let attempt=0;attempt<4;attempt++){
    const {object,ids}=await saleOpenIds(env);
    if(ids.includes(id)===open)return;
    if(await env.BUCKET.put(SALE_OPEN_KEY,JSON.stringify({groups:open?[...ids,id]:ids.filter(x=>x!==id)}),{onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'}}))return;
  }
}
const saleWaiting=book=>book.sales.filter(x=>x.source==='guide'&&!x.checked);
async function saleExpenses(env,group){
  const object=await env.BUCKET.get('rota-costs-v1/'+group.id+'.json'),lines=object?JSON.parse(await object.text()).lines:demoOnly(env,()=>demoCosts(group),[]);
  return costTotals(costRows(group.operationalPlan,lines),group).totals;
}
// The office: reads everything and saves only the records it changed, so a guide writing at the same time loses nothing.
async function salesRequest(request,env,url,user,identity){
  if(!['owner','operator'].includes(identity.role))return groupReply({error:teamNoAccess},403);
  if(!['GET','PUT'].includes(request.method))return groupReply({error:'Bu işlem desteklenmiyor.'},405);
  if(request.method==='PUT'&&!groupOrigin(request,url))return groupReply({error:'Güvenlik doğrulaması başarısız.'},403);
  try{
    const id=url.searchParams.get('group'),{state}=await groupReadObject(env);
    if(request.method==='GET'&&!id){
      const {ids}=await saleOpenIds(env),groups=state.groups.filter(g=>ids.includes(Number(g.id))).slice(0,60);
      const books=await Promise.all(groups.map(async g=>saleWaiting((await saleRead(env,g)).book).map(x=>({id:x.id,groupId:Number(g.id),groupName:g.name,type:x.type,name:x.name,date:x.date,people:x.people??x.buyers?.length??null,amount:saleAmount({type:x.type,source:null,record:x}).sale,currency:x.currency,by:x.by,at:x.at}))));
      return groupReply({waiting:books.flat().sort((a,b)=>String(b.at).localeCompare(String(a.at)))});
    }
    if(!/^[1-9]\d{0,14}$/.test(id??''))return groupReply({error:'Geçerli grup seç.'},400);
    const group=state.groups.find(g=>Number(g.id)===Number(id));
    if(!group)return groupReply({error:'Grup bulunamadı.'},404);
    const expenses=await saleExpenses(env,group),view=book=>({group:{id:Number(id),name:group.name},...Object.fromEntries(saleLists.map(list=>[list,book[list]])),...saleTotals(book,group,expenses)});
    if(request.method==='GET')return groupReply(view((await saleRead(env,group)).book));
    const text=await request.text();if(!groupBodySize(text,400000))return groupReply({error:'Kayıt çok büyük.'},413);
    let input;try{input=JSON.parse(text);}catch{return groupReply({error:'Geçersiz veri.'},400);}
    const set={},remove={};
    for(const list of saleLists){
      const rows=input?.set?.[list]??[],gone=input?.remove?.[list]??[];
      if(!Array.isArray(rows)||!Array.isArray(gone)||gone.some(x=>typeof x?.id!=='string'))return groupReply({error:'Geçersiz veri.'},400);
      set[list]=rows.map(raw=>({clean:saleClean(list,raw),rev:String(raw?.rev||'')}));remove[list]=gone;
      if(set[list].some(x=>!x.clean))return groupReply({error:'Satış, ücret veya avans kayıtlarındaki tutarları ve boş alanları kontrol et.'},400);
    }
    const actor=groupActor(user),at=new Date().toISOString();
    for(let attempt=0;attempt<4;attempt++){
      const read=await saleRead(env,group),next={};
      for(const list of saleLists){
        const rows=new Map(read.book[list].map(x=>[x.id,x]));
        for(const {id:key,rev} of [...set[list].map(x=>({id:x.clean.id,rev:x.rev})),...remove[list]])if((rows.get(key)?.rev||'')!==String(rev||''))return groupReply({error:'Değiştirdiğin bir kayıt bu sırada başka biri tarafından da değişti. Sayfayı yenileyip tekrar dene.',conflict:true},409);
        for(const {clean} of set[list]){const old=rows.get(clean.id);rows.set(clean.id,{...clean,by:old?.by||actor,at:old?.at||at,source:old?.source||'office',...(old?.email?{email:old.email}:{}),rev:crypto.randomUUID()});}
        for(const {id:key} of remove[list])rows.delete(key);
        next[list]=[...rows.values()];
        if(next[list].length>SALE_LIMIT)return groupReply({error:'Bu grubun kayıt sınırına ulaşıldı.'},413);
      }
      if(await saleWrite(env,group,read,next)){
        try{await saleOpenMark(env,Number(id),saleWaiting(next).length>0);}catch(error){console.error('Open sales index',error?.name||'Error');}
        return groupReply({ok:true,...view(next)});
      }
    }
    return groupReply({error:'Kayıt aynı anda değişti. Yeniden dene.',conflict:true},409);
  }catch(error){if(error?.message===STORE_ERROR)throw error;console.error('Sales unavailable',error?.name||'Error');return groupReply({error:'Satışlara şu anda erişilemiyor.'},503);}
}
// The guide: only own sales of assigned groups. Cost, profit, commission, fee and advances are never sent here.
const saleForGuide=(x,group)=>({groupId:Number(group.id),groupName:group.name,...Object.fromEntries(['id','type','name','date','currency','payment','people','price','amount','buyers','note','at'].filter(key=>x[key]!==undefined).map(key=>[key,x[key]])),checked:!!x.checked});
// A guide sees and changes only their own rows. The sample sales of the demo belong to the visitor's guide account.
const saleOwn=(x,email)=>x.email===email||!x.email&&/^demo-sale-\d+$/.test(x.id)&&/^rehber@demo-[0-9a-f]+\.invalid$/.test(email);
async function guideSalesRequest(request,env,url,user,identity){
  if(identity.role!=='guide')return teamReply({error:teamNoAccess},403);
  if(!['GET','POST','DELETE'].includes(request.method))return teamReply({error:'İşlem desteklenmiyor.'},405);
  if(request.method!=='GET'&&request.headers.get('Origin')!==url.origin)return teamReply({error:'İstek doğrulanamadı.'},403);
  try{
    const {state}=await groupReadObject(env),mine=state.groups.filter(g=>groupIsActive(g)&&identity.member.groups.includes(Number(g.id)));
    if(request.method==='GET'){
      const names=rows=>[...new Set(rows.map(x=>String(x||'').trim()).filter(Boolean))].slice(0,40),days=(g,type)=>(g.operationalPlan?.days||[]).filter(d=>d?.type===type).map(d=>d.title);
      const books=await Promise.all(mine.map(g=>saleRead(env,g)));
      return teamReply({
        groups:mine.map(g=>({id:Number(g.id),name:g.name,displayName:g.displayName||'',arrival:g.arrival,departure:g.departure,tours:names([...(g.operationalPlan?.optionalTours||[]).map(t=>t?.name),...days(g,'Opsiyonel tur'),...rotaChoices(env.catalog,'tours').map(([,name])=>name)]),shops:names(days(g,'Mağaza'))})),
        currencies:rotaChoices(env.catalog,'currencies').map(([code])=>code),
        sales:books.flatMap(({book},i)=>book.sales.filter(x=>saleOwn(x,identity.email)).map(x=>saleForGuide(x,mine[i]))).sort((a,b)=>String(b.at).localeCompare(String(a.at)))
      });
    }
    const text=await request.text();if(text.length>60000)return teamReply({error:'Kayıt çok uzun.'},413);
    let input;try{input=JSON.parse(text);}catch{return teamReply({error:'Geçersiz kayıt.'},400);}
    const group=mine.find(g=>Number(g.id)===input?.groupId);
    if(!group)return teamReply({error:'Bu grup atanmadı veya artık erişilebilir değil.'},404);
    const raw=input.sale&&typeof input.sale==='object'?input.sale:{},id=String(input.id||raw.id||'');
    // Only the fields a guide may write are taken from the request.
    const clean=request.method==='DELETE'?null:saleClean('sales',Object.fromEntries(['id','type','name','date','currency','payment','people','price','amount','buyers','note'].map(key=>[key,raw[key]])));
    if(request.method==='POST'){
      const people=clean?.people??clean?.buyers?.length;
      if(!clean||!clean.name||!clean.date||!clean.payment||(clean.type==='tour'?!clean.price||!people:!clean.amount))return teamReply({error:'Ad, tarih, tutar ve ödeme şeklini gir. Tur satışında kişi sayısı da gerekli.'},400);
      if(clean.date<group.arrival||clean.date>group.departure)return teamReply({error:'Tarih grubun geliş ve ayrılış günleri arasında olmalı.'},400);
      // Cash for a tour stays with the guide until it is handed over; shops are paid directly.
      if(clean.type==='tour'&&clean.payment==='cash')clean.held=true;
    }
    for(let attempt=0;attempt<5;attempt++){
      const read=await saleRead(env,group),sales=read.book.sales,old=sales.find(x=>x.id===id);
      if(old&&!saleOwn(old,identity.email))return teamReply({error:'Bu kaydı yalnız giren kişi değiştirebilir.'},403);
      if(old?.checked)return teamReply({error:'Operasyon bu satışı kontrol etti. Değişiklik için operasyona yaz.'},409);
      let next;
      if(request.method==='DELETE'){if(!old)return teamReply({ok:true});next=sales.filter(x=>x!==old);}
      else{
        if(!old&&sales.length>=SALE_LIMIT)return teamReply({error:'Bu grubun kayıt sınırına ulaşıldı.'},413);
        const office=old&&old.type===clean.type?Object.fromEntries(['cost','fixedCost','cut','rate','commission'].filter(key=>old[key]!==undefined).map(key=>[key,old[key]])):{};
        const row={...office,...clean,by:teamText(user.displayName,150)||identity.email,email:identity.email,source:'guide',at:old?.at||new Date().toISOString(),rev:crypto.randomUUID()};
        next=old?sales.map(x=>x===old?row:x):[...sales,row];
      }
      if(!await saleWrite(env,group,read,{...read.book,sales:next}))continue;
      try{await saleOpenMark(env,Number(group.id),saleWaiting({sales:next}).length>0);}catch(error){console.error('Open sales index',error?.name||'Error');}
      return teamReply({ok:true},old||request.method==='DELETE'?200:201);
    }
    return teamReply({error:'Kayıt değişti. Yeniden dene.'},409);
  }catch(error){if(error?.message===STORE_ERROR)throw error;console.error('Guide sales unavailable',error?.name||'Error');return teamReply({error:'Satışlara şu anda erişilemiyor.'},503);}
}
