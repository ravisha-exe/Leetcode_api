import test from 'node:test';
import assert from 'node:assert/strict';
import {periodRange,monthGroups,heatmapCells,yearSections} from '../public/dashboard/activity.js';
test('period selectors reconcile lifetime, year, quarter, month, leap day and totals',()=>{
 const a=[{date:'2024-02-29',submissions:2},{date:'2025-12-31',submissions:4},{date:'2026-01-01',submissions:3}];
 const today='2026-01-02',first='2024-02-29';
 const totals=(p,m)=>monthGroups(a,periodRange(p,m,today,first)).reduce((n,g)=>n+g.submissions,0);
 assert.equal(totals('all','2026-01'),9);assert.equal(totals('year','2024-09'),2);assert.equal(totals('quarter','2025-12'),4);assert.equal(totals('month','2026-01'),3);
 assert.equal(monthGroups(a,periodRange('month','2024-02',today,first))[0].days.length,29);
 const all=monthGroups(a,periodRange('all','2026-01',today,first));assert.equal(all.reduce((n,g)=>n+g.activeDays,0),3);assert.equal(all.at(-1).days.length,2);
});
test('past-year heatmap includes both anniversary dates and unique daily cells, correct weekday rows and aligned month columns',()=>{
 const dates=[{date:'2025-12-27',submissions:1},{date:'2026-07-11',submissions:2},{date:'2026-12-25',submissions:8}];
 const range=periodRange('past','2026-12','2026-12-26','2025-12-27');
 assert.deepEqual(range,{start:'2025-12-26',end:'2026-12-26'});
 const groups=monthGroups(dates,range),cells=groups.flatMap(g=>heatmapCells(g.days));
 assert.equal(cells.length,366);assert.equal(new Set(cells.map(d=>d.date)).size,366);
 assert.equal(cells.reduce((n,d)=>n+d.submissions,0),11);assert.equal(cells.filter(d=>d.submissions>0).length,3);
 const july=cells.find(d=>d.date==='2026-07-11');
 assert.equal(july.row,7);assert.equal(july.column,2);assert.equal(july.level,2);
 const dec=cells.find(d=>d.date==='2026-12-25');assert.equal(dec.row,6);assert.equal(dec.level,3);
 assert.equal(cells.at(-1).date,'2026-12-26');assert.equal(cells.at(-1).submissions,0);
});
test('lifetime heatmap splits years without losing days, including leap day and gaps',()=>{
 const dates=[{date:'2024-02-29',submissions:5},{date:'2026-01-01',submissions:2}];
 const sections=yearSections(monthGroups(dates,periodRange('all','2026-01','2026-01-02','2024-02-29')));
 assert.deepEqual(sections.map(s=>s.year),['2024','2025','2026']);
 const cells=sections.flatMap(s=>s.groups.flatMap(g=>heatmapCells(g.days)));
 assert.equal(cells.filter(d=>d.submissions>0).length,2);assert.equal(cells.reduce((n,d)=>n+d.submissions,0),7);assert.equal(cells[0].date,'2024-02-29');
 assert.equal(cells[0].row,5);assert.equal(cells.at(-1).date,'2026-01-02');
});
test('original contribution intensity has 0, 1, 2, and 3+ bins and leap anniversary is valid',()=>{
 const d=[0,1,2,3,7].map((submissions,i)=>({date:'2026-01-0'+(i+1),submissions}));
 assert.deepEqual(heatmapCells(d).map(x=>x.level),[0,1,2,3,3]);
 assert.equal(periodRange('past','2024-02','2024-02-29','2023-02-28').start,'2023-02-28');
});