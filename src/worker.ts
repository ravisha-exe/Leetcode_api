import { createInsightsService, InsightsError } from './insights.ts';
import { createClient } from './client.ts';
import { createData } from './data.ts';
import { specification } from './openapi.ts';

type AssetBinding = {fetch(request: Request): Promise<Response>};
type RateBinding = {limit(options: {key:string}): Promise<{success:boolean}>};
type EdgeCache = {match(request:Request):Promise<Response|undefined>;put(request:Request,response:Response):Promise<void>};
type Execution = {waitUntil(promise:Promise<unknown>):void};
type Env = {ASSETS:AssetBinding;API_RATE_LIMIT:RateBinding;CORS_ORIGIN?:string};

const baseHeaders={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex','Content-Type':'application/json; charset=utf-8'};
function json(body:unknown,status=200,headers:Record<string,string>={}){
  return Response.json(body,{status,headers:{...baseHeaders,...headers}});
}
function queryParams(url:URL):Record<string,unknown>{
  const q:Record<string,unknown>=Object.create(null);
  for(const [key,value] of url.searchParams){
    if(Object.hasOwn(q,key))throw new InsightsError(400,'INVALID_PARAMETER','Provide each query parameter at most once.');
    q[key]=value;
  }
  return q;
}
function segment(raw:string){
  try{return decodeURIComponent(raw);}catch{throw new InsightsError(400,'INVALID_PARAMETER','Invalid URL encoding.');}
}
function cacheable(path:string){return path.startsWith('/api/v1/')&&path!=='/api/v1/health';}
function withCors(response:Response,request:Request,env:Env){
  if(!env.CORS_ORIGIN||request.headers.get('Origin')!==env.CORS_ORIGIN)return response;
  const h=new Headers(response.headers);h.set('Access-Control-Allow-Origin',env.CORS_ORIGIN);h.append('Vary','Origin');
  return new Response(response.body,{status:response.status,headers:h});
}

export function createWorker(options:{fetcher?:typeof fetch;clock?:()=>number;cache?:EdgeCache}={}){
  return {async fetch(request:Request,env:Env,ctx:Execution):Promise<Response>{
    const url=new URL(request.url),path=url.pathname.replace(/\/$/,'')||'/';
    const isApi=path==='/'||path==='/openapi.json'||path.startsWith('/api/');
    if(!isApi){
      if(path==='/api-docs'&&!url.pathname.endsWith('/'))return Response.redirect(new URL('/api-docs/',url),308);
      if(path==='/dashboard'&&!url.pathname.endsWith('/'))return Response.redirect(new URL('/dashboard/',url),308);
      return env.ASSETS.fetch(request);
    }
    if(request.method==='OPTIONS'){
      const origin=request.headers.get('Origin');
      return origin&&origin===env.CORS_ORIGIN?new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'}}):new Response(null,{status:204});
    }
    if(request.method!=='GET'&&request.method!=='HEAD')return json({error:{code:'METHOD_NOT_ALLOWED',message:'Use GET for this public API.'}},405,{Allow:'GET, HEAD, OPTIONS'});
    const finish=(r:Response)=>withCors(request.method==='HEAD'?new Response(null,{status:r.status,headers:r.headers}):r,request,env);
    try{
      if(!env.API_RATE_LIMIT)throw new Error('Rate limit binding unavailable.');
      const limited=await env.API_RATE_LIMIT.limit({key:request.headers.get('CF-Connecting-IP')||'anonymous'});
      if(!limited.success)return finish(json({error:{code:'RATE_LIMITED',message:'Please retry in one minute.'}},429,{'Retry-After':'60','Cache-Control':'no-store'}));
      const q=queryParams(url);
      const cache=options.cache??(globalThis.caches as CacheStorage & {default?:EdgeCache}|undefined)?.default;
      // Only canonical public GETs are cached. No request-specific authentication or CORS response is stored.
      const cacheKey=new Request(url.toString(),{method:'GET'});
      if(cache&&cacheable(path)){
        try{const hit=await cache.match(cacheKey);if(hit){const h=new Headers(hit.headers);h.set('X-Edge-Cache','HIT');return finish(new Response(hit.body,{status:hit.status,headers:h}));}}catch{/* Cache unavailable: continue with upstream. */}
      }
      // Scope service state to each Worker request to avoid cross-request I/O ownership issues.
      const service=createInsightsService(options.fetcher,options.clock),data=createData(createClient(options.fetcher,options.clock));
      let body:unknown;
      if(path==='/')body={name:'LeetCode Insights API',docs:'/api-docs/',dashboard:'/dashboard/',version:'1.0.0'};
      else if(path==='/api/v1/health')body={status:'ok',service:'leetcode-insights-api'};
      else if(path==='/openapi.json')body=specification;
      else if(path==='/api/v1/compare')body=await service.compare(q.users);
      else if(path==='/api/v1/daily')body=await data.daily();
      else if(path==='/api/v1/problems')body=await data.problems(q);
      else if(path==='/api/v1/tags')body=await data.tags();
      else{
        const insight=path.match(/^\/api\/v1\/insights\/([^/]+)$/);
        const problem=path.match(/^\/api\/v1\/problems\/([^/]+)$/);
        const user=path.match(/^\/api\/v1\/users\/([^/]+)(?:\/([^/]+))?$/);
        if(insight)body=await service.load(segment(insight[1]));
        else if(problem)body=await data.problem(segment(problem[1]));
        else if(user){
          const name=segment(user[1]),kind=user[2]||'profile';
          if(kind==='profile'||kind==='badges'||kind==='skills'||kind==='languages'||kind==='calendar')body=await data.userBlock(kind,name);
          else if(kind==='solved')body=await service.load(name);
          else if(kind==='contests')body=await data.contests(name);
          else if(kind==='submissions'||kind==='accepted')body=await data.submissions(name,q.limit,kind==='accepted');
          else return finish(json({error:{code:'NOT_FOUND',message:'Unknown route. See /api-docs/.'}},404,{'Cache-Control':'no-store'}));
        }else return finish(json({error:{code:'NOT_FOUND',message:'Unknown route. See /api-docs/.'}},404,{'Cache-Control':'no-store'}));
      }
      const response=json(body,200,cacheable(path)?{'Cache-Control':'public, max-age=60','X-Edge-Cache':'MISS'}:{'Cache-Control':'no-store'});
      if(cache&&cacheable(path)){ctx.waitUntil(cache.put(cacheKey,response.clone()).catch(()=>{}));}
      return finish(response);
    }catch(error){
      const known=error instanceof InsightsError;
      if(!known)console.error(JSON.stringify({event:'worker_error',message:error instanceof Error?error.name:'Unexpected error'}));
      return finish(json({error:{code:known?error.code:'INTERNAL_ERROR',message:known?error.message:'Unexpected server error.'}},known?error.status:500,{'Cache-Control':'no-store'}));
    }
  }};
}
export default createWorker();