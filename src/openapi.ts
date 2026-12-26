const username={name:'username',in:'path',required:true,schema:{type:'string',pattern:'^[a-zA-Z0-9_-]{1,50}$'}};
const number=(name:string,max:number)=>({name,in:'query',schema:{type:'integer',minimum:name==='skip'?0:1,maximum:max}});
const text=(name:string,description:string)=>({name,in:'query',description,schema:{type:'string'}});
function op(summary:string,parameters:object[]=[]){
  return {get:{summary,parameters,responses:{'200':{description:'Successful JSON response'},'400':{description:'Invalid input'},'404':{description:'Resource not found'},'429':{description:'Rate limit reached'},'502':{description:'Upstream error'},'504':{description:'Upstream timeout'}}}};
}
const user='/api/v1/users/{username}';
export const specification={openapi:'3.0.3',info:{title:'LeetCode Insights API',version:'1.0.0',description:'Unofficial public LeetCode analytics and problem metadata. No login credentials accepted.'},servers:[{url:'/'}],paths:{
  '/api/v1/health':op('Local service health'),
  '/api/v1/insights/{username}':op('Progress analytics, current and longest streak, lifetime active days and daily submission history',[username]),
  '/api/v1/compare':op('Compare 2 or 3 profiles',[{...text('users','Comma-separated distinct usernames'),required:true}]),
  [user]:op('Public user profile',[username]),
  [user+'/badges']:op('Public badges',[username]),
  [user+'/skills']:op('Solved by topic',[username]),
  [user+'/languages']:op('Solved by programming language',[username]),
  [user+'/calendar']:op('Public submission calendar',[username]),
  [user+'/solved']:op('Difficulty breakdown and progress',[username]),
  [user+'/contests']:op('Contest rating and history',[username]),
  [user+'/submissions']:op('Recent public submissions',[username,number('limit',50)]),
  [user+'/accepted']:op('Recent public accepted submissions',[username,number('limit',50)]),
  '/api/v1/daily':op('Daily challenge metadata'),
  '/api/v1/problems':op('Search public problem metadata',[number('limit',100),number('skip',10000),text('difficulty','EASY, MEDIUM or HARD'),text('tags','Comma-separated topic slugs')]),
  '/api/v1/problems/{slug}':op('Problem metadata',[{...text('slug','Problem slug'),in:'path',required:true}]),
  '/api/v1/tags':op('List problem topic tags'),
}};
