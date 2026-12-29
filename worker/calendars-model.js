const calendarDayNames=['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];
function calendarDays(month){
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))return [];
  const [y,m]=month.split('-').map(Number);
  const days=new Date(Date.UTC(y,m,0)).getUTCDate();
  const first=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7;
  return Array.from({length:Math.ceil((first+days)/7)*7},(_,i)=>i<first||i>=first+days?'':month+'-'+String(i-first+1).padStart(2,'0'));
}
// Sources of the invented tour rows. Every other code is one of the agency's own regions.
const calendarTourSources={'demo-chios':'chios','demo-balon':'balon'};
const calendarKind=source=>Object.hasOwn(calendarTourSources,source)?calendarTourSources[source]:'bolge';
const calendarLabel=(source,catalog=rotaCatalog())=>Object.hasOwn(calendarTourSources,source)?rotaName(catalog,'tours',calendarTourSources[source]):rotaName(catalog,'regions',source);
function calendarText(value,max=165){return String(value??'').replace(/\s+/g,' ').trim().slice(0,max);}
function calendarFilter(entries,month,query,subtype){
  const q=rotaNorm(query);
  return entries.filter(r=>!(calendarKind(r[6])==='bolge'&&groupCancelled(r[3]))&&r[0].startsWith(month+'-')&&(!subtype||r[6]===subtype)&&
    (!q||rotaNorm([r[1],r[4],r[5],r[8],calendarLabel(r[6])].join(' ')).includes(q)))
    .sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1],'tr'));
}
