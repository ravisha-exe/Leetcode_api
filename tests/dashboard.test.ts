import test from 'node:test';
import assert from 'node:assert/strict';
import {periodRange,monthGroups} from '../public/dashboard/activity.js';
test('period selectors reconcile lifetime, year, quarter, month, leap day and totals',()=>{
 const a=[{date:'2024-02-29',submissions:2},{date:'2025-12-31',submissions:4},{date:'2026-01-01',submissions:3}];
 const today='2026-01-02',first='2024-02-29';
 const totals=(p,m)=>monthGroups(a,periodRange(p,m,today,first)).reduce((n,g)=>n+g.submissions,0);
 assert.equal(totals('all','2026-01'),9);assert.equal(totals('year','2024-09'),2);assert.equal(totals('quarter','2025-12'),4);assert.equal(totals('month','2026-01'),3);
 assert.equal(monthGroups(a,periodRange('month','2024-02',today,first))[0].days.length,29);
 const all=monthGroups(a,periodRange('all','2026-01',today,first));assert.equal(all.reduce((n,g)=>n+g.activeDays,0),3);assert.equal(all.at(-1).days.length,2);
});