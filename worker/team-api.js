const TEAM_KEY='rota-team-v1.json';
const teamEmail=value=>typeof value==='string'&&value.length<=254&&/^[A-Z0-9.!#$%&'*+/=?^_{}|~-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(value.trim())?value.trim().toLowerCase():'';
const teamText=(value,limit)=>typeof value==='string'&&value.length<=limit?value.trim():'';
const teamReply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const teamHTML=(html,status=200)=>new Response(html,{status,headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const teamNoAccess='Bu Rota çalışma alanı için yetkin yok.';
const teamRoleLabels={owner:'Yönetici',operator:'Operasyon',guide:'Rehber'};
const teamStateLabels={onroute:'Turda',done:'Hizmet tamamlandı',delay:'Gecikme',issue:'Sorun',request:'Açık talep'};
async function readTeam(env){
  const file=await env.BUCKET.get(TEAM_KEY),state=file?JSON.parse(await file.text()):{members:[],papers:[],reports:[]};
  if(!Array.isArray(state.members)||!Array.isArray(state.papers)||!Array.isArray(state.reports))throw Error('Invalid team store');
  return {state,revision:file?.etag||''};
}
async function teamContext(env,user){
  const ownerEmail=teamEmail(env.ROTA_TEAM_OWNER_EMAIL),email=teamEmail(user?.email);
  if(!ownerEmail)return {role:'unconfigured'};
  if(email===ownerEmail)return {role:'owner',email};
  if(!email)return {role:'denied'};
  const {state,revision}=await readTeam(env);
  const member=state.members.find(x=>x.email===email);
  return {role:member?.role||'denied',email,member,state,revision};
}
function teamGroups(shared){
  return shared.groups.filter(g=>groupIsActive(g)&&Number.isSafeInteger(g.id)&&g.id>0).map(g=>({
    id:g.id,name:String(g.name||'Grup').slice(0,140),arrival:rotaDate(g.arrival)||'',departure:rotaDate(g.departure)||''
  })).sort((a,b)=>a.arrival.localeCompare(b.arrival)||a.name.localeCompare(b.name,'tr'));
}
// The plan as a guide sees it. Only named fields pass: no price, buyer, supplier or internal note.
function teamProgram(group,transfers){
  const plan=group.operationalPlan||{},rows=[],put=(kind,place,date,time,title,...detail)=>rows.push({date:rotaDate(date)||'',time:time||'',title,detail:detail.filter(Boolean).join(' · '),kind,...(place?{place}:{})});
  for(const f of plan.flights||[])put('flight','',f.date,f.time,(f.kind||'Uçuş')+' uçuşu '+(f.flight||''),[f.from,f.to].filter(Boolean).join(' → '),f.greeter&&'Karşılayan: '+f.greeter);
  for(const h of plan.hotels||[]){
    if(!h.hotel||h.status==='İptal')continue;
    put('hotel',[h.hotel,h.city].filter(Boolean).join(', '),h.checkIn,'','Otele giriş: '+h.hotel,h.city,h.board);if(h.checkOut)put('hotel','',h.checkOut,'','Otelden çıkış: '+h.hotel,h.city);
  }
  for(const d of plan.days||[])put(d.type==='Restoran'?'meal':d.type==='Müze'?'museum':'tour',d.title&&d.title!==d.location?[d.title,d.location].filter(Boolean).join(', '):d.location||'',d.date,d.time,d.title||d.type||'Program',d.title&&d.type,d.type==='Restoran'&&d.meal,d.location);
  for(const t of plan.optionalTours||[])put('optional','',t.date,t.time,'Opsiyonel tur: '+(t.name||''),t.location,t.purchasers?.length&&t.purchasers.length+' kişi');
  for(const t of transfers){
    const span=transferWindow(t);
    if(span&&t.status!=='cancelled')put('transfer','',span.day,span.time,'Transfer: '+t.from+' → '+t.to,t.vehicle&&'Araç: '+t.vehicle,t.driver&&'Şoför: '+t.driver,t.contact&&'Karşılayan: '+t.contact);
  }
  return rows.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||(a.time||'99').localeCompare(b.time||'99'));
}
// Facts of the group for the guide's own page, again from named fields only: no supplier, price, mail or office note. A confirmation number passes only once the booking is confirmed; the vouchers carry it too.
function teamGuideInfo(group,bookings,form,now){
  const text=(value,max=180)=>String(value??'').slice(0,max),rooms=Object.fromEntries(Object.keys(bookingRooms).filter(key=>Number(group.rooms?.[key])>0).map(key=>[key,Number(group.rooms[key])]));
  const rows=bookingView({...group,status:''},bookings,now).filter(row=>row.todo!=='gone'&&row.state!=='cancelled'),known=row=>({ready:row.state==='confirmed'&&!row.changed.length,ref:row.state==='confirmed'?text(row.ref,100):''});
  return {language:text(group.language,60),guests:groupInteger(group.actualPax,1,9999),rooms,vehicle:text(group.vehicle),driver:text(group.fleetAssignment?.driver||Object.values(group.flightTransferRemaps||{}).find(x=>x?.driver)?.driver),
    emergency:text(form.contact?.emergency),hotelAddress:text(form.contact?.hotelAddress,300),hotelPhone:text(form.contact?.hotelPhone),
    hotels:rows.filter(r=>r.kind==='hotel').map(r=>({name:text(r.name),city:text(r.city),from:r.date,to:r.to,board:text(r.board,40),rooms:text(r.rooms),...known(r)})),
    meals:rows.filter(r=>r.kind==='restaurant').map(r=>({name:text(r.name),city:text(r.city),date:r.date,time:r.time,meal:text(r.meal,30),menu:text(r.menu),pax:r.pax,...known(r)}))};
}
async function teamPocket(env,state,identity,groups,shared){
  const assigned=new Set(identity.member.groups),mine=state.papers.filter(p=>p.email===identity.email&&p.released);
  const {marks}=(await todayRead(env)).state,doneAt=new Map(marks.map(m=>[m.id,m.at]));
  const transfers=mine.some(p=>p.program&&assigned.has(p.groupId))?transferVisibleItems(shared,(await readTransferBook(env)).book):[];
  const open=groups.filter(g=>assigned.has(g.id)&&mine.some(p=>p.program&&p.groupId===g.id)),bookings=open.length?(await bookingRead(env)).items:[],now=checkNow();
  const forms=new Map(await Promise.all(open.slice(0,20).map(async g=>{const file=await env.BUCKET.get('rota-documents-v1/'+g.id+'.json');return [g.id,(file?JSON.parse(await file.text()).form:demoOnly(env,()=>demoDocuments(shared.groups.find(x=>x.id===g.id)),{}))||{}];})));
  return groups.filter(g=>assigned.has(g.id)).map(g=>{
    const paper=mine.find(p=>p.groupId===g.id),full=shared.groups.find(x=>x.id===g.id);
    return {...g,displayName:String(full.displayName||'').slice(0,180),pax:groupInteger(full.pax,1,9999),paper:paper?{text:paper.text,updatedAt:paper.updatedAt}:null,
      program:paper?.program?todayTasks(g.id,teamProgram(full,transfers.filter(t=>Number(t.groupId)===g.id))).map(t=>({...t,doneAt:doneAt.get(t.id)||''})):null,info:paper?.program?teamGuideInfo(full,bookings,forms.get(g.id)||{},now):null};
  });
}
async function writeTeam(env,state,revision){
  return env.BUCKET.put(TEAM_KEY,JSON.stringify(state),{onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'}});
}
async function teamRemoveGroupAssignments(env,ids){
  for(let attempt=0;attempt<5;attempt++){
    const {state,revision}=await readTeam(env);
    const members=state.members.map(member=>({...member,groups:member.groups.filter(id=>!ids.has(Number(id)))}));
    if(JSON.stringify(members)===JSON.stringify(state.members))return true;
    // Keep released papers and field reports as historical records.
    if(await writeTeam(env,{...state,members},revision))return true;
  }
  return false;
}
async function handleTeam(request,env,url,user,identity){
  const admin=identity.role==='owner',ops=admin||identity.role==='operator',guide=identity.role==='guide';
  const which=url.pathname;
  if(which==='/api/team'&&!admin||which==='/api/team-inbox'&&!ops||which==='/api/guide'&&!guide)return teamReply({error:teamNoAccess},403);
  if(!['GET','POST','PUT'].includes(request.method)||request.method==='POST'&&which!=='/api/guide')return teamReply({error:'İşlem desteklenmiyor.'},405);
  if(request.method!=='GET'&&request.headers.get('Origin')!==url.origin)return teamReply({error:'İstek doğrulanamadı.'},403);
  try{
    const {state,revision}=identity.state?{state:identity.state,revision:identity.revision}:await readTeam(env);
    const shared=which==='/api/team-inbox'?{groups:[]}:await loadSharedState(env),groups=teamGroups(shared);
    if(request.method==='GET'){
      if(which==='/api/team')return teamReply({members:state.members,papers:state.papers,groups,revision});
      if(which==='/api/team-inbox')return teamReply({reports:state.reports.slice().reverse(),revision});
      const pocket=await teamPocket(env,state,identity,groups,shared),ids=new Set(pocket.map(g=>g.id));
      return teamReply({groups:pocket,reports:state.reports.filter(r=>r.email===identity.email&&ids.has(r.groupId)).slice(-30).reverse()});
    }
    const raw=await request.text();
    if(raw.length>24000)return teamReply({error:'Kayıt çok uzun.'},413);
    let data;try{data=JSON.parse(raw);}catch{return teamReply({error:'Geçersiz kayıt.'},400);}
    if(!data||typeof data!=='object'||Array.isArray(data))return teamReply({error:'Geçersiz kayıt.'},400);
    const now=new Date().toISOString();
    if(which==='/api/guide'){
      const group=groups.find(g=>g.id===data.groupId&&identity.member.groups.includes(g.id));
      if(!group)return teamReply({error:'Bu grup atanmadı veya artık erişilebilir değil.'},404);
      const pocket=request.method==='PUT'||data.taskId!==undefined?await teamPocket(env,state,identity,groups,shared):null;
      if(request.method==='PUT')return todayMark(env,identity,pocket,data);
      const task=pocket?.find(g=>g.id===group.id)?.program?.find(t=>t.id===data.taskId);
      if(pocket&&!task)return teamReply({error:'Bu iş programda yok. Sayfayı yenile.'},404);
      const message=teamText(data.message,700),kind=data.kind;
      if(!message||!Object.hasOwn(teamStateLabels,kind))return teamReply({error:'Durumu ve açıklamayı gir.'},400);
      if(state.reports.length>=3000)return teamReply({error:'Saha kayıt sınırına ulaşıldı.'},413);
      const recent=state.reports.findLast(r=>r.email===identity.email);
      if(recent&&Date.now()-Date.parse(recent.at)<4000)return teamReply({error:'Yeni bildirimden önce birkaç saniye bekle.'},429);
      const report={id:crypto.randomUUID(),groupId:group.id,groupName:group.name,kind,message,...(task?{taskId:task.id}:{}),email:identity.email,actor:teamText(user.displayName,150)||identity.email,at:now,closed:false};
      const saved=await writeTeam(env,{...state,reports:[...state.reports,report]},revision);
      return saved?teamReply({report},201):teamReply({error:'Liste değişti. Kaydı yeniden gönderebilirsin.'},409);
    }
    if(typeof data.revision!=='string'||data.revision!==revision)return teamReply({error:'Liste başka bir sekmede değişti. Yenile ve yeniden dene.'},409);
    let next;
    if(which==='/api/team-inbox'){
      if(typeof data.closed!=='boolean'||!state.reports.some(x=>x.id===data.id))return teamReply({error:'Saha kaydı bulunamadı.'},404);
      next={...state,reports:state.reports.map(x=>x.id===data.id?{...x,closed:data.closed,reviewedAt:now,reviewedBy:teamText(user.displayName,150)||identity.email}:x)};
    }else{
      const email=teamEmail(data.email);
      if(!email||email===identity.email||email===teamEmail(env.ROTA_TEAM_OWNER_EMAIL))return teamReply({error:'Geçerli bir ekip e-postası gir. Kendi rolünü ve ana yöneticinin rolünü buradan değiştiremezsin.'},400);
      if(data.action==='remove'){
        if(!state.members.some(x=>x.email===email))return teamReply({error:'Ekip kaydı bulunamadı.'},404);
        next={...state,members:state.members.filter(x=>x.email!==email),papers:state.papers.filter(x=>x.email!==email)};
      }else if(data.action==='member'){
        const role=data.role;
        if(!Object.hasOwn(teamRoleLabels,role)||!Array.isArray(data.groups)||data.groups.length>250||
           data.groups.some(id=>!Number.isSafeInteger(id)||!groups.some(x=>x.id===id)))return teamReply({error:'Rolü ve grup atamasını kontrol et.'},400);
        if(state.members.length>=100&&!state.members.some(x=>x.email===email))return teamReply({error:'Ekip kayıt sınırı dolu.'},413);
        const assignments=role==='guide'?[...new Set(data.groups)]:[];
        const member={email,role,groups:assignments,updatedAt:now};
        next={...state,members:[...state.members.filter(x=>x.email!==email),member],papers:state.papers.filter(p=>p.email!==email||assignments.includes(p.groupId))};
      }else if(data.action==='paper'){
        const member=state.members.find(m=>m.email===email&&m.role==='guide'),group=groups.find(g=>g.id===data.groupId);
        const text=teamText(data.text,3600),program=data.program===true;
        if(!member||!group||!member.groups.includes(group.id)||typeof data.released!=='boolean'||(data.released&&!text&&!program))return teamReply({error:'Atanmış grubu seç; metin yaz veya programı göster.'},400);
        const papers=state.papers.filter(p=>p.email!==email||p.groupId!==group.id);
        if(papers.length>=1000&&(text||program))return teamReply({error:'Cep dosyası sınırı dolu.'},413);
        if(text||program)papers.push({email,groupId:group.id,text,program,released:data.released,updatedAt:now});
        next={...state,papers};
      }else return teamReply({error:'Geçersiz işlem.'},400);
    }
    const saved=await writeTeam(env,next,revision);
    return saved?teamReply({revision:saved.etag}):teamReply({error:'Liste değişti. Yenile ve yeniden dene.'},409);
  }catch{return teamReply({error:'Ekip kayıtlarına şu anda erişilemiyor.'},503);}
}
