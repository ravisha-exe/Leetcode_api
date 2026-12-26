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
      submissionCalendar: JSON.stringify({[epoch(-3)]:2,[epoch(-1)]:1,[epoch(0)]:2}),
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
