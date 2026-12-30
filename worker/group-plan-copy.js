// Copies a group's plan to other dates. Used by the server when a group is duplicated and by the form when parts of another group are added.
// Bookings start again: confirmation numbers, PNR, greeters and the names of buyers belong to the first group and are left out.
const groupCopyDay=(date,days)=>date&&Number.isFinite(Date.parse(date))?new Date(Date.parse(date)+days*864e5).toISOString().slice(0,10):'';
const groupCopyGap=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/864e5);
function groupCopyPlan(plan,days,parts,link=()=>'tour-'+crypto.randomUUID()){
  const has=part=>parts.includes(part),rows=name=>Array.isArray(plan?.[name])?plan[name].filter(row=>row&&typeof row==='object'):[],links=new Map();
  const linked=id=>{if(!id)return '';if(!links.has(id))links.set(id,link());return links.get(id);};
  const move=(row,...keys)=>Object.fromEntries(keys.map(key=>[key,groupCopyDay(row[key],days)]));
  const wanted=row=>row.type==='Restoran'?has('restaurants'):row.type==='Opsiyonel tur'?has('optionalTours'):has('days');
  return {
    hotels:has('hotels')?rows('hotels').filter(row=>row.status!=='İptal').map(row=>({...row,...move(row,'checkIn','checkOut'),status:'Taslak',confirmation:''})):[],
    flights:has('flights')?rows('flights').map(({pnr,...row})=>({...row,id:crypto.randomUUID(),...move(row,'date'),greeter:''})):[],
    days:rows('days').filter(wanted).map(row=>({...row,...move(row,'date'),linkId:linked(row.linkId)})),
    optionalTours:has('optionalTours')?rows('optionalTours').map(row=>({...row,...move(row,'date'),linkId:linked(row.linkId),purchasers:[]})):[]
  };
}
