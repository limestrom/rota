// Swedish writes ISO dates; the operation day is always Istanbul's.
const checkNow=()=>new Date().toLocaleString('sv-SE',{timeZone:'Europe/Istanbul'}).slice(0,16).replace(' ','T');
async function checkSources(env,shared){
  const failed=[],part=async(name,read)=>{try{return await read();}catch(error){console.error('Daily check source failed',name,error?.name||'Error');failed.push(name);return null;}};
  const [transfers,confirmations,bookings,reports]=await Promise.all([
    part('Transferler',async()=>transferVisibleItems(shared,(await readTransferBook(env)).book)),
    part('Teyitler',async()=>{const o=await env.BUCKET.get('rota-confirmations-v1.json');return o?JSON.parse(await o.text()).records:demoOnly(env,demoConfirmations,{records:[]}).records;}),
    part('Rezervasyonlar',async()=>(await bookingRead(env)).items),
    part('Saha bildirimleri',async()=>(await readTeam(env)).state.reports)
  ]);
  return {transfers,confirmations,bookings,reports,failed};
}
async function checkRequest(request,env,url){
  if(request.method!=='GET')return groupReply({error:'Bu ekran salt okunur.'},405);
  const now=checkNow();
  const day=url.searchParams.has('gun')?rotaDate(url.searchParams.get('gun')):now.slice(0,10),days=Number(url.searchParams.get('sure')||7);
  if(!day||![3,7,14,30].includes(days))return groupReply({error:'Gün veya süre geçersiz.'},400);
  try{
    const shared=await loadSharedState(env),{failed,...sources}=await checkSources(env,shared);
    return groupReply({day,until:checkAdd(day,days),days,kinds:checkKinds,failed,...checkList({groups:shared.groups,...sources,catalog:env.catalog,day,until:checkAdd(day,days),now})});
  }catch(error){console.error('Daily check unavailable',error?.name||'Error');return groupReply({error:'Eksikler şu anda denetlenemiyor.'},503);}
}
