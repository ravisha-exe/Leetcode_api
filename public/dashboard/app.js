import {periodRange,monthGroups,heatmapCells,yearSections} from './activity.js';
const form=document.querySelector('#search'),input=document.querySelector('#users'),results=document.querySelector('#results'),status=document.querySelector('#status'),button=form.querySelector('button');
const make=(tag,text,className)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(className)el.className=className;return el;};
const pct=n=>n==null?'N/A':n+'%';
const fmt=n=>Number.isFinite(n)?new Intl.NumberFormat('en-IN').format(n):'N/A';
const niceMonth=m=>new Intl.DateTimeFormat('en',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T00:00:00Z'));
const niceDate=d=>new Intl.DateTimeFormat('en',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
function graph(activity){
  const wrap=make('section',null,'activity-panel');
  if(!activity.historyComplete){wrap.append(make('h3','Submission activity'),make('p','This profile has not made its submission calendar public. Activity totals are unavailable.','activity-note'));return wrap;}
  const headline=make('h3',null,'heatmap-title'),headlineCount=make('strong',null,'heatmap-count'),headlineLabel=make('span');
  headline.append(headlineCount,headlineLabel);
  const summary=make('div',null,'heatmap-summary');summary.setAttribute('aria-live','polite');
  const activeText=make('span'),maxText=make('span','All-time max streak: '+fmt(activity.longestStreakInCalendar));summary.append(activeText,maxText);
  const periods=[['past','Past year'],['month','Monthly'],['quarter','Quarterly'],['year','Yearly'],['all','All time']];
  const controls=make('div',null,'period-controls'),tabs=make('div',null,'period-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Activity period');
  let period='past';
  const pickerLabel=make('label','Period month','period-label'),picker=make('input');
  picker.type='month';picker.value=activity.asOfDate.slice(0,7);picker.min=(activity.firstActiveDate??activity.asOfDate).slice(0,7);picker.max=activity.asOfDate.slice(0,7);pickerLabel.append(picker);
  const stats=make('p',null,'period-stats');stats.setAttribute('aria-live','polite');
  const chart=make('div',null,'heatmap-chart');
  const detail=make('p','Hover or select a square to see its date and submission count.','day-detail');detail.setAttribute('aria-live','polite');
  const legend=make('div',null,'legend');legend.append(make('span','Less'));
  for(const [level,label] of [[0,'0'],[1,'1'],[2,'2'],[3,'3 or more']]){const square=make('i',null,'level-'+level);square.title=label+' submissions';square.setAttribute('aria-label',square.title);legend.append(square);}
  legend.append(make('span','More'));
  const tabButtons=[];
  function renderStrip(groups){
    const scroll=make('div',null,'heatmap-scroll');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Submission calendar, scroll horizontally if necessary');
    const strip=make('div',null,'heatmap-months');
    for(const group of groups){
      const month=make('div',null,'heatmap-month'),grid=make('div',null,'heatmap-month-grid');const cells=heatmapCells(group.days);
      grid.style.gridTemplateColumns='repeat('+Math.max(1,...cells.map(d=>d.column))+',var(--tile))';
      for(const d of cells){
        const n=d.submissions,tile=make('button',null,'contribution-cell level-'+d.level);
        tile.type='button';tile.style.gridRow=String(d.row);tile.style.gridColumn=String(d.column);tile.dataset.date=d.date;tile.dataset.submissions=String(n);
        tile.title=fmt(n)+' submission'+(n===1?'':'s')+' on '+niceDate(d.date);tile.setAttribute('aria-label',tile.title);
        tile.addEventListener('click',()=>{detail.textContent=tile.title;});
        tile.addEventListener('focus',()=>{detail.textContent=tile.title;});
        grid.append(tile);
      }
      const label=make('span',niceMonth(group.month).split(' ')[0],'heatmap-month-label');label.title=niceMonth(group.month);label.setAttribute('aria-label',label.title);if(period==='past'&&group===groups[0]&&group.days.length<7)label.style.visibility='hidden';
      month.append(grid,label);strip.append(month);
    }
    scroll.append(strip);return scroll;
  }
  function draw(){
    const fixed=period==='all'||period==='past';pickerLabel.hidden=fixed;
    tabButtons.forEach(([key,b])=>b.setAttribute('aria-pressed',String(key===period)));
    let selected=picker.value;if(!/^\d{4}-\d{2}$/.test(selected)||selected<picker.min||selected>picker.max){selected=activity.asOfDate.slice(0,7);picker.value=selected;}
    const range=periodRange(period,selected,activity.asOfDate,activity.firstActiveDate),groups=monthGroups(activity.activityAllTime,range);
    const count=groups.reduce((n,m)=>n+m.activeDays,0),submissions=groups.reduce((n,m)=>n+m.submissions,0);
    headlineCount.textContent=fmt(submissions);
    headlineLabel.textContent=' submissions '+({past:'in the past year',month:'in the selected month',quarter:'in the selected quarter',year:'in the selected year',all:'of all time'}[period]);
    activeText.textContent='Total active days: '+fmt(count);
    stats.textContent=niceDate(range.start)+' – '+niceDate(range.end)+' (UTC)';
    chart.replaceChildren();detail.textContent='Hover or select a square to see its date and submission count.';
    if(period==='all'){
      for(const year of yearSections(groups)){
        const yearPanel=make('div',null,'heatmap-year');
        const total=year.groups.reduce((n,g)=>n+g.submissions,0),active=year.groups.reduce((n,g)=>n+g.activeDays,0);
        yearPanel.append(make('h4',year.year+' · '+fmt(total)+' submissions · '+fmt(active)+' active days'),renderStrip(year.groups));chart.append(yearPanel);
      }
    }else chart.append(renderStrip(groups));
  }
  for(const [key,title] of periods){const b=make('button',title,'period-button');b.type='button';b.addEventListener('click',()=>{period=key;draw();});tabs.append(b);tabButtons.push([key,b]);}
  picker.addEventListener('change',draw);
  controls.append(tabs,pickerLabel);
  const foot=make('div',null,'heatmap-footer');foot.append(stats,legend);
  wrap.append(headline,summary,controls,chart,foot,detail);draw();return wrap;
}
function card(profile){
  const el=make('article',null,'card'),a=profile.activity;el.append(make('h2',profile.username));
  for(const [label,value] of [['Solved',fmt(profile.solved)],['Completion',pct(profile.completionPercent)],['Submission acceptance',pct(profile.acceptanceRate)],['Rank',fmt(profile.ranking)],['Current streak',fmt(a.currentStreak)+' days'],['Longest streak (all time)',fmt(a.longestStreakInCalendar)+' days'],['Active days (all time)',fmt(a.totalActiveDays)],['Total submissions (all time)',fmt(a.totalSubmissions)],['LeetCode max streak ('+a.calendarYear+')',fmt(a.leetCodeCalendarStreak)+' days']]){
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