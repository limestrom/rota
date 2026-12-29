async function reportRequest(request,env,url){
  if(request.method!=='GET')return groupReply({error:'Bu ekran salt okunur.'},405);
  const period=reportPeriod(url.searchParams,checkNow().slice(0,10));
  if(!period)return groupReply({error:'Tarih aralığı geçersiz. En çok 24 ay seçebilirsin.'},400);
  try{
    const view=reportView((await loadSharedState(env)).groups,{...period,all:url.searchParams.get('hepsi')==='1'});
    if(url.searchParams.get('bicim')!=='csv')return groupReply(view);
    return new Response(reportCsv(view),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="rota-rapor-'+period.from+'-'+period.to+'.csv"','Cache-Control':'no-store'}});
  }catch(error){console.error('Report unavailable',error?.name||'Error');return groupReply({error:'Raporlar şu anda okunamıyor.'},503);}
}
