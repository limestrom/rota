const contractText=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():null;
const contractDate=v=>!v||/^20\d\d-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(v)&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
function contractNormalize(raw,old={}){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  if((raw.kind??old.kind)==='guide')return guideNormalize(raw,old);
  const limits={kind:12,name:180,city:100,contact:180,contactInfo:240,menuName:180,meal:40,includes:1600,roomType:120,board:60,rateTerms:1800,currency:3,status:20};
  const out={};for(const [key,max] of Object.entries(limits)){out[key]=contractText(raw[key]??old[key]??'',max);if(out[key]===null)return null;}
  if(!['restaurant','hotel'].includes(out.kind)||!out.name||!out.city||!out.currency||!/^[A-Z]{3}$/.test(out.currency)||!['Aktif','Pasif'].includes(out.status||'Aktif'))return null;
  const validFrom=String(raw.validFrom??old.validFrom??''),validTo=String(raw.validTo??old.validTo??'');
  if(!contractDate(validFrom)||!contractDate(validTo)||validFrom&&validTo&&validFrom>validTo)return null;
  // Written only when used, so older contracts stay as they are.
  const email=contractText(raw.email??old.email??'',254);if(email===null||email&&!teamEmail(email))return null;
  if(email||old.email)out.email=teamEmail(email);
  out.validFrom=validFrom;out.validTo=validTo;out.status=out.status||'Aktif';
  for(const key of ['price','singleRate','doubleRate','tripleRate']){const v=raw[key]??old[key]??'';if(v===''||v===null){out[key]=null;continue;}const n=Number(v);if(!Number.isFinite(n)||n<0||n>99999999)return null;out[key]=Math.round(n*100)/100;}
  if(out.kind==='restaurant'&&(!out.menuName||out.price==null))return null;
  if(out.kind==='hotel'&&!out.roomType)return null;
  return out;
}
// A guide is kept in the same list as the contracts: name, phone, badge number and languages, without any price.
function guideNormalize(raw,old={}){
  const out={kind:'guide'};
  for(const [key,max] of [['name',120],['phone',60],['licence',40],['status',20]]){out[key]=contractText(raw[key]??old[key]??'',max);if(out[key]===null)return null;}
  const languages=raw.languages??old.languages??[];
  // Groups keep several guides as one text, so these marks cannot be part of a name.
  if(!out.name||/[,;/\n]/.test(out.name)||!['Aktif','Pasif'].includes(out.status||'Aktif')||!Array.isArray(languages)||languages.length>20||languages.some(x=>!contractText(x,60)))return null;
  return {...out,status:out.status||'Aktif',languages:[...new Set(languages.map(x=>x.trim()))]};
}
const guideTwin=(items,value,id)=>value.kind==='guide'&&items.some(x=>x.kind==='guide'&&x.id!==id&&!x.archived&&rotaCatalogKey(x.name)===rotaCatalogKey(value.name));
async function contractsRequest(request,env,url,user,identity){
  const reply=(value,status=200,headers={})=>Response.json(value,{status,headers:{'Cache-Control':'no-store',...headers}});
  if(!['owner','operator'].includes(identity.role))return reply({error:teamNoAccess},403);
  const key='rota-contracts-v1.json';
  try{
    const object=await env.BUCKET.get(key),items=object?JSON.parse(await object.text()):env.ROTA_REQUIRE_DATA==='1'?[]:demoContracts();
    if(!Array.isArray(items))return reply({error:'Kontrat veritabanı okunamadı.'},503);
    if(request.method==='GET')return reply({items,revision:object?.etag||'new'});
    if(!['POST','PUT','DELETE'].includes(request.method))return reply({error:'İşlem desteklenmiyor.'},405);
    if(request.headers.get('Origin')!==url.origin)return reply({error:'İstek doğrulanamadı.'},403);
    const bodyText=await request.text();if(bodyText.length>40000)return reply({error:'Kayıt çok büyük.'},413);
    let body;try{body=JSON.parse(bodyText||'{}')}catch{return reply({error:'Geçersiz veri.'},400)}
    if(String(body.revision||'')!==(object?.etag||'new'))return reply({error:'Kontrat veritabanı güncellendi. Yenileyip tekrar dene.',conflict:true},409);
    const actor=String(user.displayName||user.email||'Rota kullanıcısı').slice(0,120),now=new Date().toISOString();
    const refusal=item=>item?.kind==='guide'?'Rehberin adını, telefonunu ve dillerini kontrol et. Adda virgül veya / olamaz.':'Zorunlu alanları, fiyat bilgilerini ve e-posta adresini kontrol et.',twin=()=>reply({error:'Bu isimde bir rehber zaten var.'},409);
    let next=items;
    if(request.method==='POST'){
      const value=contractNormalize(body.item);if(!value)return reply({error:refusal(body.item)},400);
      if(guideTwin(items,value))return twin();
      next=[...items,{...value,id:crypto.randomUUID(),createdAt:now,createdBy:actor,updatedAt:now,updatedBy:actor,archived:false}];
    }else{
      const id=String(body.id||''),index=items.findIndex(x=>x.id===id);if(index<0)return reply({error:'Kontrat kaydı bulunamadı.'},404);
      next=[...items];
      if(request.method==='DELETE')next[index]={...items[index],archived:true,updatedAt:now,updatedBy:actor};
      else {const value=contractNormalize(body.item,items[index]);if(!value)return reply({error:refusal(body.item)},400);if((!items[index].archived||body.restore===true)&&guideTwin(items,value,id))return twin();next[index]={...items[index],...value,archived:body.restore===true?false:items[index].archived,updatedAt:now,updatedBy:actor};}
    }
    const saved=await env.BUCKET.put(key,JSON.stringify(next),{start:demoStart(env,demoContracts),onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'}});
    if(!saved)return reply({error:'Kontrat listesi eşzamanlı değişti. Yenileyip tekrar dene.',conflict:true},409);
    return reply({ok:true,items:next,revision:saved.etag});
  }catch{return reply({error:'Kontrat veritabanına ulaşılamadı.'},503)}
}
