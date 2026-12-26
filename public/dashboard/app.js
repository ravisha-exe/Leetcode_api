import {periodRange,monthGroups} from './activity.js';
const form=document.querySelector('#search'),input=document.querySelector('#users'),results=document.querySelector('#results'),status=document.querySelector('#status'),button=form.querySelector('button');
const make=(tag,text,className)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(className)el.className=className;return el;};
const pct=n=>n==null?'N/A':n+'%';
const fmt=n=>Number.isFinite(n)?new Intl.NumberFormat('en-IN').format(n):'N/A';
const niceMonth=m=>new Intl.DateTimeFormat('en',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T00:00:00Z'));
const niceDate=d=>new Intl.DateTimeFormat('en',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
function graph(activity){
  const wrap=make('section',null,'activity-panel');wrap.append(make('h3','Submission activity'));
  if(!activity.historyComplete){wrap.append(make('p','This profile has not made its submission calendar public. Activity totals are unavailable.','activity-note'));return wrap;}
  const periods=[['all','All time'],['month','Monthly'],['quarter','Quarterly'],['year','Yearly']];
  const controls=make('div',null,'period-controls'),tabs=make('div',null,'period-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Activity period');
  let period='all';
  const pickerLabel=make('label','Period month','period-label'),picker=make('input');
  picker.type='month';picker.value=activity.asOfDate.slice(0,7);picker.min=(activity.firstActiveDate??activity.asOfDate).slice(0,7);picker.max=activity.asOfDate.slice(0,7);pickerLabel.append(picker);
  const stats=make('p',null,'period-stats');stats.setAttribute('aria-live','polite');
  const chart=make('div',null,'activity-chart'),detail=make('p','Select a day for its submission count.','day-detail');detail.setAttribute('aria-live','polite');
  const legend=make('div',null,'legend');legend.append(make('span','Submissions/day:'));
  for(const [level,label] of [[0,'0'],[1,'1-2'],[2,'3-5'],[3,'6-9'],[4,'10+']]){const item=make('span',label,'legend-item'),square=make('i',null,'level-'+level);square.setAttribute('aria-hidden','true');item.prepend(square);legend.append(item);}
  const tabButtons=[];
  function draw(){
    pickerLabel.hidden=period==='all';legend.hidden=period==='all';detail.hidden=period==='all';
    tabButtons.forEach(([key,b])=>b.setAttribute('aria-pressed',String(key===period)));
    let selected=picker.value;if(!/^\d{4}-\d{2}$/.test(selected)||selected<picker.min||selected>picker.max){selected=activity.asOfDate.slice(0,7);picker.value=selected;}
    const range=periodRange(period,selected,activity.asOfDate,activity.firstActiveDate),groups=monthGroups(activity.activityAllTime,range);
    const count=groups.reduce((n,m)=>n+m.activeDays,0),submissions=groups.reduce((n,m)=>n+m.submissions,0);
    stats.textContent=niceDate(range.start)+' – '+niceDate(range.end)+' | '+fmt(count)+' active days | '+fmt(submissions)+' submissions';
    chart.replaceChildren();
    if(period==='all'){
      const max=Math.max(1,...groups.map(m=>m.submissions)),bars=make('div',null,'monthly-bars');bars.setAttribute('aria-label','Lifetime monthly submission totals');
      for(const m of groups){const row=make('div',null,'month-row'),track=make('div',null,'month-track'),fill=make('div',null,'month-fill');fill.style.width=m.submissions>0?Math.max(2,100*m.submissions/max)+'%':'0%';track.append(fill);row.append(make('span',niceMonth(m.month),'month-name'),track,make('span',fmt(m.submissions)+' submissions · '+fmt(m.activeDays)+'d','month-value'));row.title=m.month+': '+m.submissions+' submissions, '+m.activeDays+' active days';bars.append(row);}
      chart.append(bars);
    }else{
      const months=make('div',null,'calendar-months');
      for(const group of groups){const section=make('div',null,'calendar-month'),grid=make('div',null,'calendar-grid');section.append(make('h4',niceMonth(group.month)));
        for(const day of ['S','M','T','W','T','F','S'])grid.append(make('span',day,'weekday'));
        const first=new Date(group.days[0].date+'T00:00:00Z').getUTCDay();for(let i=0;i<first;i++)grid.append(make('span',null,'day-spacer'));
        for(const day of group.days){const n=day.submissions,level=n===0?0:n<=2?1:n<=5?2:n<=9?3:4,tile=make('button',String(Number(day.date.slice(-2))),'day-tile level-'+level);tile.type='button';tile.title=niceDate(day.date)+': '+n+' submissions';tile.setAttribute('aria-label',tile.title);tile.addEventListener('click',()=>{detail.textContent=tile.title;});grid.append(tile);}
        section.append(grid,make('small',fmt(group.activeDays)+' active days · '+fmt(group.submissions)+' submissions'));months.append(section);}
      chart.append(months);detail.textContent='Select a day for its submission count.';
    }
  }
  for(const [key,title] of periods){const b=make('button',title,'period-button');b.type='button';b.addEventListener('click',()=>{period=key;draw();});tabs.append(b);tabButtons.push([key,b]);}
  picker.addEventListener('change',draw);controls.append(tabs,pickerLabel);wrap.append(controls,stats,legend,detail,chart);draw();return wrap;
}
function card(profile){
  const el=make('article',null,'card'),a=profile.activity;el.append(make('h2',profile.username));
  for(const [label,value] of [['Solved',fmt(profile.solved)],['Completion',pct(profile.completionPercent)],['Submission acceptance',pct(profile.acceptanceRate)],['Rank',fmt(profile.ranking)],['Current streak',fmt(a.currentStreak)+' days'],['Longest streak (all time)',fmt(a.longestStreakInCalendar)+' days'],['Active days (all time)',fmt(a.totalActiveDays)],['Total submissions (all time)',fmt(a.totalSubmissions)],['LeetCode calendar streak ('+a.calendarYear+')',fmt(a.leetCodeCalendarStreak)+' days']]){
    const row=make('div',null,'metric');row.append(make('span',label),make('strong',String(value)));el.append(row);
  }
  const note=!a.historyComplete?'Public activity calendar unavailable.':a.lastActiveDate?'Last recorded activity: '+niceDate(a.lastActiveDate)+' (UTC). '+(a.todayActive?'Activity recorded today.':'No activity recorded today yet.'):'No public submission activity recorded.';
  el.append(make('p',note+' Current streak counts consecutive active days through today or yesterday, not the daily-challenge streak.','activity-note'));
  for(const item of profile.breakdown){el.append(make('p',item.difficulty+' · '+fmt(item.solved)+'/'+fmt(item.available)));const bar=make('div',null,'bar'),fill=make('div');fill.style.width=Math.max(0,Math.min(100,item.completionPercent??0))+'%';bar.append(fill);el.append(bar);}
  el.append(graph(a),make('small','Calendar retrieved '+new Date(a.fetchedAt).toLocaleString()+' · All dates use UTC. Source: public LeetCode calendar.','data-freshness'));return el;
}
form.addEventListener('submit',async event=>{
  event.preventDefault();status.className='';button.disabled=true;status.textContent='Fetching public LeetCode statistics and complete activity history…';
  try{const names=input.value.split(',').map(v=>v.trim());if(names.length>3||names.some(n=>!/^[a-zA-Z0-9_-]{1,50}$/.test(n)))throw new Error('Enter one to three valid usernames.');if(new Set(names.map(n=>n.toLowerCase())).size!==names.length)throw new Error('Enter distinct usernames.');
    const url=names.length===1?'/api/v1/insights/'+encodeURIComponent(names[0]):'/api/v1/compare?users='+encodeURIComponent(names.join(','));
    const response=await fetch(url,{signal:AbortSignal.timeout(25000),cache:'no-store'}),body=await response.json().catch(()=>null);
    if(!response.ok||!body)throw new Error(body?.error?.message||'Unable to retrieve activity. Try again.');
    const profiles=body.profiles??[body];if(!Array.isArray(profiles)||profiles.some(p=>!p.activity))throw new Error('Profile data is unavailable. Try refreshing.');
    results.replaceChildren(...profiles.map(card));status.textContent='Loaded '+profiles.length+' profile'+(profiles.length===1?'':'s')+'.';
  }catch(error){status.className='error';status.textContent=(error.name==='TimeoutError'?'LeetCode is taking too long. Please try again.':error.message||'Something went wrong. Try again.')+(results.childElementCount?' Previous results remain displayed.':'');}
  finally{button.disabled=false;}
});