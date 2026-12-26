const DAY=86400000;
const iso=d=>new Date(d).toISOString().slice(0,10);
const date=s=>Date.parse(s+'T00:00:00Z');
const monthStart=(y,m)=>Date.UTC(y,m,1);
export function periodRange(period,month,asOf,firstActiveDate){
  const end=date(asOf),[y,m]=month.split('-').map(Number);
  let start,boundary;
  if(period==='all'){start=date(firstActiveDate||asOf);boundary=end;}
  else if(period==='year'){start=monthStart(y,0);boundary=monthStart(y+1,0)-DAY;}
  else if(period==='quarter'){const q=Math.floor((m-1)/3)*3;start=monthStart(y,q);boundary=monthStart(y,q+3)-DAY;}
  else{start=monthStart(y,m-1);boundary=monthStart(y,m)-DAY;}
  return {start:iso(start),end:iso(Math.min(boundary,end))};
}
export function monthGroups(activity,range){
  const daily=new Map(activity.map(d=>[d.date,d.submissions])),groups=[];
  for(let t=date(range.start);t<=date(range.end);t+=DAY){
    const day=iso(t),month=day.slice(0,7);
    let group=groups.at(-1);
    if(!group||group.month!==month){group={month,days:[],submissions:0,activeDays:0};groups.push(group);}
    const n=daily.get(day)??0;
    group.days.push({date:day,submissions:n});group.submissions+=n;if(n>0)group.activeDays++;
  }
  return groups;
}