'use strict';
const form = document.querySelector('#search');
const input = document.querySelector('#users');
const results = document.querySelector('#results');
const status = document.querySelector('#status');
const button = form.querySelector('button');
const make = (tag, text, className) => {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
};
const pct = n => n == null ? 'N/A' : n + '%';
function card(profile) {
  const el = make('article', null, 'card');
  el.append(make('h2', profile.username));
  for (const [label, value] of [['Solved', profile.solved], ['Completion', pct(profile.completionPercent)], ['Submission acceptance',pct(profile.acceptanceRate)], ['Rank',profile.ranking ?? 'N/A'], ['Current streak',profile.activity.currentStreak + ' days'], ['Active days (30d)',profile.activity.activeDaysLast30]]) {
    const row = make('div',null,'metric');
    row.append(make('span',label),make('strong',String(value)));
    el.append(row);
  }
  for (const item of profile.breakdown) {
    el.append(make('p', item.difficulty + ' · ' + item.solved + '/' + item.available));
    const bar = make('div',null,'bar'), fill = make('div');
    fill.style.width = Math.max(0, Math.min(100, item.completionPercent ?? 0)) + '%';
    bar.append(fill);el.append(bar);
  }
  el.append(make('p','Last 30 days (UTC)'));
  const heat = make('div',null,'heatmap');
  for (const day of profile.activity.activityLast30) {
    const tile = make('span',null,day.submissions > 0 ? 'active' : '');
    tile.title = day.date + ': ' + day.submissions + ' submissions';
    tile.setAttribute('aria-label',tile.title);
    heat.append(tile);
  }
  el.append(heat);
  return el;
}
form.addEventListener('submit',async event => {
  event.preventDefault();results.replaceChildren();status.className='';button.disabled=true;status.textContent='Fetching public LeetCode statistics…';
  try {
    const names = input.value.split(',').map(v=>v.trim());
    if(names.length>3 || names.some(name=>!/^[a-zA-Z0-9_-]{1,50}$/.test(name))) throw new Error('Enter one to three valid usernames.');
    const url = names.length===1 ? '/api/v1/insights/'+encodeURIComponent(names[0]) : '/api/v1/compare?users='+encodeURIComponent(names.join(','));
    const response = await fetch(url);
    const body = await response.json();
    if(!response.ok) throw new Error(body.error?.message || 'Unable to load results.');
    const profiles = body.profiles ?? [body];
    results.append(...profiles.map(card));status.textContent='Loaded '+profiles.length+' profile'+(profiles.length===1?'':'s')+'.';
  } catch(error) {status.className='error';status.textContent=error.message || 'Something went wrong. Try again.';}
  finally {button.disabled=false;}
});
