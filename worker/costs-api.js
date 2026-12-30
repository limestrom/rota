// Prices of one group. Only the office may read or write them.
async function costsRequest(request,env,url,user,identity){
  if(!['owner','operator'].includes(identity.role))return groupReply({error:teamNoAccess},403);
  if(!['GET','PUT'].includes(request.method))return groupReply({error:'Bu işlem desteklenmiyor.'},405);
  if(request.method==='PUT'&&!groupOrigin(request,url))return groupReply({error:'Güvenlik doğrulaması başarısız.'},403);
  const id=url.searchParams.get('group');
  if(!/^[1-9]\d{0,14}$/.test(id??''))return groupReply({error:'Geçerli grup seç.'},400);
  try{
    const {state}=await groupReadObject(env),group=state.groups.find(g=>Number(g.id)===Number(id));
    if(!group)return groupReply({error:'Grup bulunamadı.'},404);
    const key='rota-costs-v1/'+id+'.json',object=await env.BUCKET.get(key),sample=()=>({groupName:group.name,lines:demoCosts(group)});
    const saved=object?JSON.parse(await object.text()):demoOnly(env,sample,{lines:[]}),revision=object?.etag||'';
    const view=(lines,rev)=>({group:{id:Number(id),name:group.name},lines,revision:rev,...costTotals(costRows(group.operationalPlan,lines),group)});
    if(request.method==='GET')return groupReply(view(saved.lines,revision));
    const text=await request.text();if(!groupBodySize(text,400000))return groupReply({error:'Kayıt çok büyük.'},413);
    let input;try{input=JSON.parse(text);}catch{return groupReply({error:'Geçersiz veri.'},400);}
    if(input?.revision!==revision)return groupReply({error:'Maliyetler başka bir ekranda değişti. Bu ekrandaki değişiklikler duruyor; güncel kaydı görmek için sayfayı yenile.',conflict:true},409);
    const lines=costLines(input.lines);
    if(!lines)return groupReply({error:'Maliyetlerdeki tutarları, adetleri ve para birimini kontrol et.'},400);
    const result=await env.BUCKET.put(key,JSON.stringify({groupName:group.name,lines,updatedAt:new Date().toISOString(),updatedBy:groupActor(user)}),{start:demoStart(env,sample),onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'}});
    if(!result)return groupReply({error:'Maliyetler aynı anda değişti. Yeniden dene.',conflict:true},409);
    return groupReply({ok:true,...view(lines,result.etag)});
  }catch(error){if(error?.message===STORE_ERROR)throw error;console.error('Group costs unavailable',error?.name||'Error');return groupReply({error:'Maliyetlere şu anda erişilemiyor.'},503);}
}
