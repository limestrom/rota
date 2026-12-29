    function localISO(date=new Date()){let y=date.getFullYear(),m=String(date.getMonth()+1).padStart(2,'0'),d=String(date.getDate()).padStart(2,'0');return y+'-'+m+'-'+d}
    function parseDate(value){let [y,m,d]=String(value||'').split('-').map(Number);return y?new Date(y,m-1,d):null}
    function addDays(value,days){let d=parseDate(value)||new Date();d.setDate(d.getDate()+days);return localISO(d)}
    function dayDiff(a,b){let da=parseDate(a),db=parseDate(b);return da&&db?Math.round((db-da)/86400000):0}
    function shortDate(value){let d=parseDate(value);return d?String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0'):'—'}
    function longDate(value){let d=parseDate(value);return d?new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'long',weekday:'long'}).format(d):'Tarih seç'}
    function sourceNo(g){return Number(g.sourceN)||Number(g.id)||9999}
    function monthBounds(){
      const first=selectedDate().slice(0,7)+'-01';
      const start=parseDate(first);
      const last=localISO(new Date(start.getFullYear(),start.getMonth()+1,0));
      return {first,last};
    }
    function groups(){
      const {first,last}=monthBounds();
      return data.groups.filter(g=>!g.sheetInactive&&!g.sheetCancelled&&!groupCancelled(g.pax)&&g.arrival&&g.departure&&g.arrival<=last&&g.departure>=first)
        .sort((a,b)=>sourceNo(a)-sourceNo(b));
    }
    function normalizedGuide(value){
      return String(value||'').trim().replace(/\s+/g,' ').toLocaleUpperCase('tr-TR');
    }
    function operations(){
      const tours=[];
      for(const group of groups()){
        const guide=normalizedGuide(group.guide),bundle=group.programBundle;
        const legacyNumber=group.operation?.number;
        const validDates=group.arrival&&group.departure&&group.arrival<=group.departure;
        const tour=(bundle&&tours.find(item=>item.bundle===bundle))||tours.find(item=>{
          if(group.monthlySourceMatched)return false;
          if(bundle||item.bundle)return false;
          if(guide){
            return item.guide===guide&&validDates&&item.overlapStart&&
              group.arrival<item.overlapEnd&&group.departure>item.overlapStart;
          }
          return !item.guide&&legacyNumber&&item.legacyNumber===legacyNumber;
        });
        if(tour){
          tour.members.push(group);
          tour.bundle||=bundle;
          tour.sortN=Math.min(tour.sortN,sourceNo(group));
          tour.overlapStart=[tour.overlapStart,group.arrival].filter(Boolean).sort().at(-1);
          tour.overlapEnd=[tour.overlapEnd,group.departure].filter(Boolean).sort()[0];
        }else{
          tours.push({
            key:'g-'+group.id,number:legacyNumber||group.sourceN||group.id,
            legacyNumber,guide,bundle,members:[group],sortN:sourceNo(group),
            overlapStart:validDates?group.arrival:'',overlapEnd:validDates?group.departure:''
          });
        }
      }
      return tours.map(tour=>({
        ...tour,
        members:tour.members.sort((a,b)=>sourceNo(a)-sourceNo(b)||(a.arrival||'9999').localeCompare(b.arrival||'9999')),
        pax:tour.members.reduce((sum,group)=>sum+(Number(group.pax)||0),0),
        guides:[...new Set(tour.members.map(group=>String(group.guide||'').trim()).filter(Boolean))],
        start:tour.members.map(group=>group.arrival).filter(Boolean).sort()[0]||'',
        end:tour.members.map(group=>group.departure).filter(Boolean).sort().at(-1)||''
      })).sort((a,b)=>(a.start||'9999').localeCompare(b.start||'9999')||a.sortN-b.sortN);
    }
    function selectedDate(){return $('date').value||localISO()}
    function isActive(g,date=selectedDate()){return !!(g.arrival&&g.departure&&date>=g.arrival&&date<=g.departure)}
    function isUpcoming(g,date=selectedDate()){let diff=dayDiff(date,g.arrival);return diff>0&&diff<=7}
    function isReady(g){return Array.isArray(g.checks)&&rotaReady(rotaCatalog(),g.checks)}
    function operationReady(op){return op.members.every(isReady)}
    function operationActive(op){return op.members.some(g=>isActive(g))}
    function operationUpcoming(op){return op.members.some(g=>isUpcoming(g))}
    function relativeText(op){let date=selectedDate();if(op.end<date)return'bitti';if(op.start>date){let n=dayDiff(date,op.start);return n+' gün sonra başlıyor'}let n=dayDiff(date,op.end);return n===0?'bugün bitiyor':n+' gün kaldı'}
    function countsFor(op,index){let done=op.members.filter(g=>!!g.checks?.[index]).length;return{done,total:op.members.length,cls:done===op.members.length?'done':done?'partial':'missing'}}

