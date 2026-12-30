// The quotation of one group and its profit and loss. Only the office may read or write it.
async function profitRequest(request,env,url,user,identity){
  if(!['owner','operator'].includes(identity.role))return groupReply({error:teamNoAccess},403);
  if(!['GET','PUT'].includes(request.method))return groupReply({error:'Bu işlem desteklenmiyor.'},405);
  if(request.method==='PUT'&&!groupOrigin(request,url))return groupReply({error:'Güvenlik doğrulaması başarısız.'},403);
  const id=url.searchParams.get('group');
  if(!/^[1-9]\d{0,14}$/.test(id??''))return groupReply({error:'Geçerli grup seç.'},400);
  try{
    const {state}=await groupReadObject(env),group=state.groups.find(g=>Number(g.id)===Number(id));
    if(!group)return groupReply({error:'Grup bulunamadı.'},404);
    const key='rota-profit-v1/'+id+'.json',sample=()=>({groupName:group.name,quote:demoQuote(group)});
    const [object,costs,sales,money,work]=await Promise.all([env.BUCKET.get(key),env.BUCKET.get('rota-costs-v1/'+id+'.json'),saleRead(env,group),env.BUCKET.get('rota-finance-v1/'+id+'.json'),env.BUCKET.get('projects-v1.json')]);
    const saved=object?JSON.parse(await object.text()):demoOnly(env,sample,{quote:null}),revision=object?.etag||'';
    const lines=costs?JSON.parse(await costs.text()).lines:demoOnly(env,()=>demoCosts(group),[]);
    const booked=finStats(money?JSON.parse(await money.text()):demoOnly(env,()=>demoFinance(group),finEmpty())).filter(t=>t.actualCount).map(t=>({currency:t.currency,digits:t.digits,income:t.actualIncome,out:t.actualExpense+t.actualStaff}));
    const projects=(work?JSON.parse(await work.text())?.projects||[]:[]).filter(p=>p.type==='Kotasyon'&&(!p.archived||p.id===saved.quote?.projectId)).map(p=>({id:String(p.id),name:[p.code,p.name].filter(Boolean).join(' · ')}));
    const view=(quote,rev)=>({group:{id:Number(id),name:group.name},quote,revision:rev,projects,finance:booked,result:profitView({group,lines,book:sales.book,quote})});
    if(request.method==='GET')return groupReply(view(saved.quote,revision));
    const text=await request.text();if(!groupBodySize(text))return groupReply({error:'Kayıt çok büyük.'},413);
    let input;try{input=JSON.parse(text);}catch{return groupReply({error:'Geçersiz veri.'},400);}
    if(input?.revision!==revision)return groupReply({error:'Kotasyon başka bir ekranda değişti. Bu ekrandaki değişiklikler duruyor; güncel kaydı görmek için sayfayı yenile.',conflict:true},409);
    const quote=profitQuote(input.quote);
    if(!quote||quote.projectId&&!projects.some(p=>p.id===quote.projectId)&&quote.projectId!==saved.quote?.projectId)return groupReply({error:'Kotasyondaki tutarları, adetleri ve kurları kontrol et.'},400);
    const result=await env.BUCKET.put(key,JSON.stringify({groupName:group.name,quote,updatedAt:new Date().toISOString(),updatedBy:groupActor(user)}),{start:demoStart(env,sample),onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'}});
    if(!result)return groupReply({error:'Kotasyon aynı anda değişti. Yeniden dene.',conflict:true},409);
    return groupReply({ok:true,...view(quote,result.etag)});
  }catch(error){if(error?.message===STORE_ERROR)throw error;console.error('Profit unavailable',error?.name||'Error');return groupReply({error:'Kâr ve zarara şu anda erişilemiyor.'},503);}
}
