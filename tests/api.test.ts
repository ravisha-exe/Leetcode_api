import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/app.ts';
import type {Server} from 'node:http';
const fixture=(username:string)=>({allQuestionsCount:[{difficulty:'All',count:100},{difficulty:'Easy',count:30},{difficulty:'Medium',count:50},{difficulty:'Hard',count:20}],matchedUser:{username,profile:{ranking:123},submitStats:{acSubmissionNum:[{difficulty:'All',count:10,submissions:12},{difficulty:'Easy',count:5},{difficulty:'Medium',count:4},{difficulty:'Hard',count:1}],totalSubmissionNum:[{difficulty:'All',count:10,submissions:20}]},userCalendar:{activeYears:[],streak:0,totalActiveDays:0,submissionCalendar:'{}'}}});
const fake:typeof fetch=async(_url,init)=>{
  const {query,variables}=JSON.parse(String(init?.body));
  if(query.includes('CodingInsights'))return Response.json({data:variables.username==='missing'?{allQuestionsCount:[],matchedUser:null}:fixture(variables.username)});
  if(query.includes('Profile('))return Response.json({data:{matchedUser:{username:variables.username,profile:{ranking:123}}}});
  if(query.includes('Daily{'))return Response.json({data:{activeDailyCodingChallengeQuestion:{date:'2026-01-01',question:{title:'Example',titleSlug:'example'}}}});
  if(query.includes('Catalog('))return Response.json({data:{questionList:{totalNum:1,data:[{title:'Example'}]}}});
  return new Response('unavailable',{status:503});
};
test('HTTP endpoints, dashboard, validation, and upstream errors',async()=>{
  const app=createApp({fetcher:fake,clock:()=>Date.UTC(2026,0,15)});
  const server:Server=app.listen(0,'127.0.0.1');
  await new Promise<void>(r=>server.once('listening',r));
  try{
    const port=(server.address() as {port:number}).port;const base='http://127.0.0.1:'+port;
    const read=async(path:string,expected:number)=>{const res=await fetch(base+path);assert.equal(res.status,expected);return res;};
    assert.equal((await (await read('/api/v1/health',200)).json()).status,'ok');
    assert.equal((await (await read('/api/v1/insights/alice',200)).json()).solved,10);
    assert.equal((await (await read('/api/v1/compare?users=alice,bob',200)).json()).profiles.length,2);
    assert.equal((await (await read('/api/v1/users/alice',200)).json()).username,'alice');
    await read('/api/v1/daily',200);await read('/api/v1/problems?limit=3',200);
    await read('/api/v1/compare?users=alice,ALICE',400);
    await read('/api/v1/insights/missing',404);
    await read('/api/v1/problems?limit=999',400);
    await read('/api/v1/users/alice/badges',502);
    await read('/api/v1/no-such-route',404);
    assert.match(await(await read('/dashboard/',200)).text(),/LeetCode/);
    await read('/openapi.json',200);
  }finally{await new Promise<void>((resolve,reject)=>server.close(err=>err?reject(err):resolve()));}
});
