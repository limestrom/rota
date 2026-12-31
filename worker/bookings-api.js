const BOOKING_KEY='rota-bookings-v1.json',BOOKING_KEEP=400,BOOKING_DAY_LIMIT=200;
async function bookingRead(env){
  const object=await env.BUCKET.get(BOOKING_KEY),book=object?JSON.parse(await object.text()):demoOnly(env,demoBookings,{items:[]});
  if(!Array.isArray(book.items))throw Error('Invalid bookings store');
  return {object,items:book.items};
}
const bookingOff=group=>group.status==='Cancelled'||!!group.sheetCancelled||groupCancelled(group.pax);
const bookingView=(group,items,now)=>bookingRows(group,items.filter(i=>i.groupId===Number(group.id)),{day:now.slice(0,10),now,closed:bookingOff(group)});
// The address written on the contract; older contracts keep it inside the free contact line.
function bookingAddress(contracts,row){
  const same=contracts.filter(c=>c.kind===row.kind&&!c.archived&&bookingSame(c.name)===bookingSame(row.name)),near=same.filter(c=>bookingSame(c.city)===bookingSame(row.city));
  for(const c of near.length?near:same){const found=teamEmail(c.email)||teamEmail(String(c.contactInfo||'').match(/[^\s,;<>()]+@[^\s,;<>()]+/)?.[0]);if(found)return found;}
  return '';
}
async function bookingContracts(env){
  const object=await env.BUCKET.get('rota-contracts-v1.json');
  return object?JSON.parse(await object.text()):demoOnly(env,demoContracts,[]);
}
// demo: nothing leaves Rota. live: an address of the agency is connected. own: the person sends from their own mail program.
const bookingMode=env=>env.ROTA_REQUIRE_DATA!=='1'?'demo':typeof env.ROTA_MAIL==='function'?'live':'own';
function bookingMail(raw){
  const to=teamEmail(raw?.to),subject=typeof raw?.subject==='string'?raw.subject.trim():'',text=typeof raw?.text==='string'?raw.text.trim():'';
  return to&&subject&&subject.length<=200&&!/[\r\n]/.test(subject)&&text&&text.length<=6000&&Object.hasOwn(bookingMails,raw.type)?{type:raw.type,to,subject,text}:null;
}
// The status and the confirmation number of a hotel live in the plan, where the group form and the vouchers read them.
async function bookingPlanWrite(env,groupId,row,state,ref,actor){
  for(let attempt=0;attempt<4;attempt++){
    const {object,state:shared}=await groupReadObject(env),index=shared.groups.findIndex(g=>Number(g.id)===groupId),group=shared.groups[index],hotel=group?.operationalPlan?.hotels?.[row.index];
    if(!hotel||bookingSame(hotel.hotel)!==bookingSame(row.name)||(hotel.checkIn||'')!==row.date)return 'moved';
    const status=bookingPlanWords[state]||'Taslak';
    if((hotel.status||'Taslak')===status&&(hotel.confirmation||'')===ref)return '';
    if(group.hotelImportsMigrated!==true)return 'locked';
    const hotels=group.operationalPlan.hotels.map((h,i)=>i===row.index?{...h,status,confirmation:ref}:h);
    shared.groups[index]={...group,operationalPlan:{...group.operationalPlan,hotels},updatedAt:new Date().toISOString(),updatedBy:actor};
    if(await groupWriteObject(env,object,shared))return '';
  }
  return 'busy';
}
async function bookingsRequest(request,env,url,user,identity){
  if(!['owner','operator'].includes(identity.role))return groupReply({error:teamNoAccess},403);
  if(!['GET','POST'].includes(request.method))return groupReply({error:'Bu işlem desteklenmiyor.'},405);
  if(request.method==='POST'&&!groupOrigin(request,url))return groupReply({error:'Güvenlik doğrulaması başarısız.'},403);
  try{
    const now=checkNow(),day=now.slice(0,10),sender=groupActor(user);
    if(request.method==='GET'){
      const [{state},{items},contracts,services]=await Promise.all([groupReadObject(env),bookingRead(env),bookingContracts(env),
        env.BUCKET.get('rota-confirmations-v1.json').then(async o=>o?JSON.parse(await o.text()).records:demoOnly(env,demoConfirmations,{records:[]}).records)]);
      const groups=state.groups.filter(g=>groupIsActive(g)&&rotaDate(g.arrival)&&g.departure>=day).map(g=>{
        const key=confirmationGroup(g)?.groupKey,rows=bookingView(g,items,now).filter(row=>!row.past).map(row=>({...row,address:row.email||bookingAddress(contracts,row)}));
        // Hotel and meal answers are followed above; the other services keep their own screen.
        const other=bookingOff(g)?[]:services.filter(r=>r.group?.groupKey===key&&!['hotel','meal'].includes(r.service)&&r.date>=day).map(r=>({service:rotaName(env.catalog,'confirmationServices',r.service)||r.service,date:r.date,state:r.status==='confirmed'?'confirmed':r.status==='sent'?'asked':'draft',late:r.status!=='confirmed'&&!!r.deadline&&r.deadline<=now}));
        return {id:Number(g.id),name:g.name,displayName:g.displayName||'',agency:g.agency||'',arrival:g.arrival,departure:g.departure,pax:g.pax||0,off:bookingOff(g),rows,other};
      }).filter(g=>g.rows.length||g.other.length).sort((a,b)=>a.arrival.localeCompare(b.arrival)||a.name.localeCompare(b.name,'tr'));
      return groupReply({day,now,groups,mode:bookingMode(env),office:identity.agencyName||'',sender,replyTo:teamEmail(user.email)});
    }
    const text=await request.text();if(!groupBodySize(text,20000))return groupReply({error:'Gönderilen kayıt çok büyük.'},413);
    let input;try{input=JSON.parse(text);}catch{return groupReply({error:'Geçersiz veri.'},400);}
    const line=(value,max)=>typeof value==='string'&&value.trim().length<=max?value.trim():null,groupId=Number(input?.groupId);
    if(!Number.isSafeInteger(groupId)||typeof input.key!=='string'||!['save','send','sent'].includes(input.action))return groupReply({error:'Geçersiz veri.'},400);
    const sending=input.action!=='save',mail=sending?bookingMail(input.mail):null,deadline=input.deadline?localOperationTime(input.deadline):'',ref=line(input.ref??'',100),note=line(input.note??'',500),email=input.email?teamEmail(input.email):'';
    if(sending&&!mail)return groupReply({error:'Alıcı adresini, konuyu ve metni kontrol et.'},400);
    if(input.deadline&&!deadline||ref===null||note===null||input.email&&!email||!sending&&!Object.hasOwn(bookingStates,input.state))return groupReply({error:'Son yanıt zamanını, e-posta adresini ve alan uzunluklarını kontrol et.'},400);
    const {state:shared}=await groupReadObject(env),group=shared.groups.find(g=>Number(g.id)===groupId);
    if(!group||!groupIsActive(group))return groupReply({error:'Grup bulunamadı.'},404);
    const mode=bookingMode(env),find=items=>bookingView(group,items,now).find(row=>row.key===input.key),stale=()=>groupReply({error:'Bu rezervasyon başka bir ekranda değişti. Güncel hâli yüklendi.',conflict:true},409);
    let read=await bookingRead(env),row=find(read.items);
    if(!row||row.rev!==String(input.rev||''))return stale();
    const gone=row.todo==='gone',state=!sending?input.state:mail.type==='cancel'?'cancelled':mail.type==='reminder'?row.state:'asked';
    if(gone&&!['cancelled',row.state].includes(state)||!gone&&state==='cancelled'&&!sending)return groupReply({error:'Bu durum bu rezervasyon için seçilemez.'},400);
    if(sending&&(mail.type==='cancel'?!['asked','confirmed'].includes(row.state):gone||mail.type==='reminder'&&row.state!=='asked'))return groupReply({error:'Bu e-posta bu rezervasyonun durumuna uymuyor.'},400);
    const entry=sending?{type:mail.type,to:mail.to,subject:mail.subject,at:new Date().toISOString(),by:sender,how:input.action==='sent'?'own':mode}:null;
    if(input.action==='send'){
      if(mode==='own')return groupReply({error:'Rota’ya gönderen adres bağlanmamış. E-postayı kendi programınla gönder.'},409);
      if(mode==='live'){
        const since=new Date(Date.now()-864e5).toISOString();
        if(read.items.reduce((n,i)=>n+(i.mails||[]).filter(m=>m.how==='live'&&m.at>=since).length,0)>=BOOKING_DAY_LIMIT)return groupReply({error:'Bir günde gönderilebilecek e-posta sınırına ulaşıldı.'},429);
        try{await env.ROTA_MAIL({to:mail.to,subject:mail.subject,text:mail.text,name:identity.agencyName||'Rota',replyTo:teamEmail(user.email)});}
        catch(error){console.error('Booking mail failed',error?.code||error?.name||'Error');return groupReply({error:'E-posta gönderilemedi. Rezervasyonun durumu değişmedi.'},502);}
      }
    }
    // A sent mail cannot be taken back, so from here on a problem says that it has gone.
    const lost=()=>groupReply({error:input.action==='send'?'E-posta gönderildi ama durum kaydedilemedi. Yeniden gönderme; durumu elle işaretle.':'Kayıt sırasında başka bir değişiklik oldu. Yeniden dene.',conflict:true},409);
    const nextRef=!sending?ref:mail.type==='request'?'':row.ref;
    if(row.kind==='hotel'&&!gone){
      const problem=await bookingPlanWrite(env,groupId,row,state,nextRef,sender);
      if(problem==='locked')return groupReply({error:'Eski otel arşivinin taşınması bekleniyor; oteller henüz değiştirilemez.'},422);
      if(problem)return lost();
    }
    const old=bookingPlus(day,-BOOKING_KEEP),keeps=!sending&&(gone||state===row.state&&!input.accept),told=Object.fromEntries(['date','to','time','meal','menu','pax','rooms','board'].map(k=>[k,row[k]]));
    for(let attempt=0;attempt<5;attempt++){
      if(attempt)read=await bookingRead(env);
      const before=read.items.find(i=>i.id===row.id);
      if(row.id&&before?.rev!==row.rev||!row.id&&attempt&&find(read.items)?.id)return lost();
      // Saving a note must not hide that the plan changed after the supplier was asked.
      const facts=sending&&mail.type==='cancel'||sending&&mail.type==='reminder'||keeps&&before?.facts?before?.facts||told:told;
      const item={id:row.id||crypto.randomUUID(),groupId,groupName:group.name,kind:row.kind,name:row.name,city:row.city,state,facts,
        ref:nextRef,deadline:sending?mail.type==='cancel'?'':deadline||row.deadline:deadline,note:sending?row.note:note,email:sending?mail.to:email,mails:[...(entry?[entry]:[]),...(before?.mails||[])].slice(0,12),rev:crypto.randomUUID(),updatedAt:new Date().toISOString(),updatedBy:sender};
      const items=[...read.items.filter(i=>i.id!==item.id&&(i.facts?.to||i.facts?.date||day)>=old),item];
      if(await env.BUCKET.put(BOOKING_KEY,JSON.stringify({items}),{start:demoStart(env,demoBookings),onlyIf:read.object?{etagMatches:read.object.etag}:{etagDoesNotMatch:'*'}}))return groupReply({ok:true,mode:entry?.how||''});
    }
    return lost();
  }catch(error){console.error('Bookings unavailable',error?.name||'Error');return groupReply({error:'Rezervasyonlara şu anda erişilemiyor.'},503);}
}
