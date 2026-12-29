// A rename is matched by identical city/dates first; otherwise only when exactly one hotel
// left the plan and exactly one new hotel entered it. Anything else is listed as manual.
function linkedFlightChanges(before,after){
  if(before.flightIdentityReview)return [];
  const old=before.operationalPlan?.hotels||[],next=after.operationalPlan?.hotels||[];
  const anchor=h=>JSON.stringify([h.city||'',h.checkIn||'',h.checkOut||'']);
  const names=new Map();
  for(const h of old){
    const matches=next.filter(n=>anchor(n)===anchor(h));
    if(!h.hotel||matches.length!==1||old.filter(n=>anchor(n)===anchor(h)).length!==1)continue;
    const name=matches[0].hotel;if(!name||name===h.hotel)continue;
    if(next.some(n=>n.hotel===h.hotel))continue;
    if(names.has(h.hotel)&&names.get(h.hotel)!==name)names.set(h.hotel,null);else if(!names.has(h.hotel))names.set(h.hotel,name);
  }
  const unique=rows=>[...new Set(rows.map(h=>h.hotel).filter(Boolean))];
  const gone=unique(old).filter(name=>!next.some(h=>h.hotel===name));
  const used=new Set(names.values());
  const openOld=gone.filter(name=>!names.has(name)),openNew=unique(next).filter(name=>!old.some(h=>h.hotel===name)&&!used.has(name));
  if(openOld.length===1&&openNew.length===1&&![...names.values()].includes(null))names.set(openOld[0],openNew[0]);
  const prevGuide=groupGuideValue(before),nextGuide=groupGuideValue(after),result=[];
  const flights=after.operationalPlan?.flights||[];
  for(const f of flights){
    const prior=(before.operationalPlan?.flights||[]).find(x=>x.id===f.id);
    if(!prior)continue;
    for(const field of ['from','to','greeter']){
      if(f[field]!==prior[field]||!f[field])continue;
      const value=field==='greeter'?(prevGuide!==nextGuide&&f[field]===prevGuide?nextGuide:null):names.get(f[field]);
      if(field!=='greeter'&&value==null&&gone.includes(f[field]))result.push({groupId:before.id,group:before.name,flightId:f.id,flight:f.flight,date:f.date,field,old:f[field],manual:true});
      else if(value!=null&&value!==f[field])result.push({groupId:before.id,group:before.name,flightId:f.id,flight:f.flight,date:f.date,field,old:f[field],value});
    }
  }
  return result;
}
function linkedFlightApply(group,changes){
  if(!changes.length)return;
  group.operationalPlan={...group.operationalPlan,flights:group.operationalPlan.flights.map(f=>{
    const result={...f};for(const c of changes)if(!c.manual&&c.groupId===group.id&&c.flightId===f.id&&result[c.field]===c.old)result[c.field]=c.value;return result;
  })};
}
function linkedFlightDecision(input,changes){
  if(!changes.length||!input.linkReview)return null;
  if(!['update','keep'].includes(input.linkDecision)||JSON.stringify(input.linkChanges)!==JSON.stringify(changes))return groupReply({error:'Bağlı uçuşları kontrol edin.',linkChanges:changes},422);
  return null;
}
