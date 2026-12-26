import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarStats, createInsightsService, summarize, validateCompare, validateUsername } from '../src/insights.ts';

const now = Date.UTC(2026, 0, 15);
const epoch = (days: number) => (now + days * 86400000) / 1000;
function fixture(username = 'alice', solved = 30) {
  const count = (difficulty: string, n: number, submissions = n) => ({difficulty, count:n, submissions});
  return {
    allQuestionsCount: [count('Hard',100),count('All',1000),count('Easy',300),count('Medium',600)],
    matchedUser: {
      username, profile: {ranking: 1234},
      submitStats: {
        acSubmissionNum: [count('Medium',10),count('All',solved,40),count('Hard',0),count('Easy',20)],
        totalSubmissionNum: [count('All',solved,80)],
      },
      userCalendar: {activeYears:[2026],streak:2,totalActiveDays:3,submissionCalendar:JSON.stringify({[epoch(-3)]:2,[epoch(-1)]:1,[epoch(0)]:2})},
    },
  };
}

test('validates usernames and distinct comparison size', () => {
  assert.equal(validateUsername('dev_123'), 'dev_123');
  assert.throws(() => validateUsername('../bad'));
  assert.deepEqual(validateCompare('alice, bob'), ['alice','bob']);
  assert.throws(() => validateCompare('alice, ALICE'));
  assert.throws(() => validateCompare('a,b,c,d'));
});
test('computes difficulty-independent completion and accepted submission rate', () => {
  const result = summarize(fixture(),now);
  assert.equal(result.solved,30);
  assert.equal(result.completionPercent,3);
  assert.equal(result.acceptanceRate,50);
  assert.deepEqual(result.breakdown.map(i=>i.solved),[20,10,0]);
  assert.equal(result.activity.currentStreak,2);
  assert.equal(result.activity.activeDaysLast30,3);
  assert.equal(result.activity.totalActiveDays,3);
  assert.equal(result.activity.totalSubmissions,5);
  assert.equal(result.activity.historyComplete,true);
  assert.equal(result.activity.submissionsLast30,5);
  assert.equal(result.activity.activityLast30.length,30);
});
test('yesterday counts for an active streak; older streak is inactive', () => {
  assert.equal(calendarStats(JSON.stringify({[epoch(-1)]:1,[epoch(-2)]:1}),now).currentStreak,2);
  const stats=calendarStats(JSON.stringify({[epoch(-6)]:1,[epoch(-5)]:1,[epoch(1)]:2}),now);
  assert.equal(stats.currentStreak,0);
  assert.equal(stats.longestStreakInCalendar,2);
});
test('coalesces duplicate requests, caches results and orders comparison', async () => {
  let calls=0;
  const fetcher: typeof fetch = async (_url,init) => {
    calls++;
    const username=JSON.parse(init?.body as string).variables.username;
    return Response.json({data:fixture(username,username==='bob'?60:30)});
  };
  const service=createInsightsService(fetcher,()=>now);
  await Promise.all([service.load('alice'),service.load('ALICE')]);
  assert.equal(calls,1);
  const cmp=await service.compare('alice,bob');
  assert.equal(calls,2);
  assert.deepEqual(cmp.leadersBySolved.map(p=>p.username),['bob','alice']);
});
test('distinguishes missing users and upstream failures; does not cache errors', async () => {
  let calls=0;
  const service = createInsightsService(async () => {calls++; return Response.json({data:{matchedUser:null,allQuestionsCount:[]}});},()=>now);
  await assert.rejects(service.load('missing'),{status:404});
  await assert.rejects(service.load('missing'),{status:404});
  assert.equal(calls,2);
  const failed = createInsightsService(async () => new Response('offline',{status:503}));
  await assert.rejects(failed.load('alice'),{status:502});
});

test('lifetime activity reconciles upstream years, deduplicates days and crosses New Year',async()=>{
  const date = Date.UTC(2026,0,2);
  const raw = (year:number,month:number,d:number,count:number) => JSON.stringify({[Date.UTC(year,month,d)/1000]:count});
  const f=fixture();
  f.matchedUser.userCalendar={activeYears:[2024,2025,2026],streak:1,totalActiveDays:1,submissionCalendar:raw(2026,0,1,3)};
  const history={2024:{activeYears:[2024,2025,2026],streak:1,totalActiveDays:1,submissionCalendar:raw(2024,1,29,2)},2025:{activeYears:[2024,2025,2026],streak:1,totalActiveDays:1,submissionCalendar:raw(2025,11,31,4)}};
  const stats=summarize(f,date,history).activity;
  assert.equal(stats.totalActiveDays,3);
  assert.equal(stats.totalSubmissions,9);
  assert.equal(stats.currentStreak,2);
  assert.equal(stats.longestStreakInCalendar,2);
  assert.equal(stats.todayActive,false);
  assert.equal(stats.lastActiveDate,'2026-01-01');
  assert.deepEqual(stats.activeYears,[2024,2025,2026]);
  assert.equal(stats.firstActiveDate,'2024-02-29');
  assert.equal(stats.leetCodeCalendarStreak,1);
  assert.throws(()=>summarize(f,date,{2025:history[2025]}),{status:502});
  assert.throws(()=>summarize(f,date,{...history,2024:{...history[2024],totalActiveDays:2}}),{status:502});
  let calls=0;
  const service=createInsightsService(async(_url,init)=>{
    calls++; const query=JSON.parse(String(init?.body)).query;
    return Response.json({data:query.includes('CodingHistory') ? {matchedUser:{y2024:history[2024],y2025:history[2025]}} : f});
  },()=>date);
  assert.equal((await service.load('alice')).activity.totalActiveDays,3);
  assert.equal(calls,2);
  await service.load('ALICE');
  assert.equal(calls,2);
});
test('empty calendar is valid but malformed counts are not',()=>{
  const a=calendarStats('{}',now);
  assert.equal(a.totalActiveDays,0);
  assert.equal(a.currentStreak,0);
  assert.equal(a.lastActiveDate,null);
  assert.equal(a.activityAllTime.length,0);
  assert.throws(()=>calendarStats('{"invalid":3}',now),{status:502});
  assert.throws(()=>calendarStats(JSON.stringify({[epoch(0)]:-1}),now),{status:502});
  assert.equal(calendarStats([JSON.stringify({[epoch(0)]:3}),JSON.stringify({[epoch(0)]:3})],now).totalSubmissions,3);
});
test('private calendar never becomes fabricated zeroes or bypasses permission',async()=>{
  const f=fixture(),privateProfile={...f,matchedUser:{...f.matchedUser,userCalendar:null}};
  const service=createInsightsService(async()=>Response.json({data:privateProfile,errors:[{message:'no permission to check the calendar.',path:['matchedUser','userCalendar']}]}),()=>now);
  const r=await service.load('private-user');assert.equal(r.solved,30);assert.equal(r.activity.historyComplete,false);assert.equal(r.activity.totalActiveDays,null);assert.equal(r.activity.currentStreak,null);assert.equal(r.activity.activityAllTime.length,0);
  const broken=createInsightsService(async()=>Response.json({data:privateProfile,errors:[{message:'unexpected failure',path:['matchedUser','userCalendar']}]}),()=>now);
  await assert.rejects(broken.load('broken'),{status:502});
});
test('permission error bubbling null does not erase public profile statistics',async()=>{
  let calls=0;
  const service=createInsightsService(async(_url,init)=>{
    calls++;const q=JSON.parse(String(init?.body)).query;
    return q.includes('CodingBasic')?Response.json({data:fixture()}):Response.json({data:{matchedUser:null},errors:[{message:'no permission to check the calendar.',path:['matchedUser','userCalendar']}]});
  },()=>now);
  const p=await service.load('alice');assert.equal(p.solved,30);assert.equal(p.activity.historyComplete,false);assert.equal(p.activity.totalActiveDays,null);assert.equal(calls,2);
});