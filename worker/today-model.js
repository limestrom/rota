// Small texts of the guide's day screen.
function todayLeft(time,clock){
  const minutes=value=>Number(value.slice(0,2))*60+Number(value.slice(3,5)),gap=minutes(time)-minutes(clock.slice(11,16)),n=Math.abs(gap);
  if(!n)return 'Şimdi';
  return [n>=60&&Math.floor(n/60)+' saat',n%60&&n%60+' dakika'].filter(Boolean).join(' ')+(gap>0?' sonra':' geçti');
}
const todayPrefix=task=>[task.time,task.title].filter(Boolean).join(' ').slice(0,200)+': ';
