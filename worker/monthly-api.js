async function monthlyProgramRequest(request,env){
  if(!request.headers.get('x-rota-internal-user-id'))return groupReply({error:'Oturum aç.'},401);
  if(request.method!=='GET')return groupReply({error:'İşlem desteklenmiyor.'},405);
  if(env.ROTA_REQUIRE_DATA==='1')return groupReply({groups:[],cancelled:[],regions:[],live:false,tabs:[],checked:null});
  const groups=demoProgramRows(),regions=demoCalendarRows('bolge').map(r=>({date:r[0],name:r[1],region:r[6],restaurant:r[4],guide:r[8],pax:r[3]}));
  return groupReply({groups,cancelled:[],regions,live:false,tabs:[...new Set(groups.map(g=>g.tab))].map(title=>({title})),checked:new Date().toISOString()});
}

// A new source record never inherits another group's operational or personal assignments.
function monthlySourceRecord(row,id){
  return {id,hotelImportsMigrated:true,sheetCancelled:false,owner:row.owner||'',programBundle:row.bundle||'',sheetNotes:row.notes||'',
    name:row.name,agency:row.agency||'',arrival:row.start,departure:row.end,sourceN:row.sourceN||String(row.line||''),pax:row.pax??null,
    guides:row.guide||'',guide:row.guide||'',vehicle:row.vehicle||'',checks:[false,false,false,false],route:[],itinerary:'',notes:'',regionInfo:null};
}
