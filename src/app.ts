import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import { fileURLToPath } from 'node:url';
import { createClient } from './client.ts';
import { createData } from './data.ts';
import { createInsightsService, InsightsError } from './insights.ts';
import { specification } from './openapi.ts';
const publicRoot = fileURLToPath(new URL('../public/dashboard/',import.meta.url));

export function createApp(options: {fetcher?:typeof fetch; clock?:()=>number} = {}) {
  const app=express();
  const service=createInsightsService(options.fetcher,options.clock);
  const data=createData(createClient(options.fetcher,options.clock));
  app.disable('x-powered-by');
  const proxy=Number(process.env.TRUST_PROXY ?? 0);
  if(Number.isInteger(proxy)&&proxy>0)app.set('trust proxy',proxy);
  app.use(cors({origin:process.env.CORS_ORIGIN || false}));
  app.use((_req,res,next)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');next();});
  app.use(rateLimit({windowMs:60_000,limit:60,standardHeaders:'draft-7',legacyHeaders:false,message:{error:{code:'RATE_LIMITED',message:'Please retry in one minute.'}}}));
  type Work=(req:Request)=>unknown|Promise<unknown>;
  function get(path:string, fn:Work){
    app.get(path,async(req,res,next)=>{try{res.json(await fn(req));}catch(err){next(err);}});
  }
  get('/',()=>({name:'LeetCode Insights API',docs:'/api-docs',dashboard:'/dashboard/',version:'1.0.0'}));
  get('/api/v1/health',()=>({status:'ok',service:'leetcode-insights-api'}));
  get('/api/v1/insights/:username',req=>service.load(req.params.username));
  get('/api/v1/compare',req=>service.compare(req.query.users));
  const user='/api/v1/users/:username';
  get(user,req=>data.userBlock('profile',req.params.username));
  get(user+'/badges',req=>data.userBlock('badges',req.params.username));
  get(user+'/skills',req=>data.userBlock('skills',req.params.username));
  get(user+'/languages',req=>data.userBlock('languages',req.params.username));
  get(user+'/calendar',req=>data.userBlock('calendar',req.params.username));
  get(user+'/solved',req=>service.load(req.params.username));
  get(user+'/contests',req=>data.contests(req.params.username));
  get(user+'/submissions',req=>data.submissions(req.params.username,req.query.limit));
  get(user+'/accepted',req=>data.submissions(req.params.username,req.query.limit,true));
  get('/api/v1/daily',()=>data.daily());
  get('/api/v1/problems',req=>data.problems(req.query));
  get('/api/v1/problems/:slug',req=>data.problem(req.params.slug));
  get('/api/v1/tags',()=>data.tags());
  get('/openapi.json',()=>specification);
  app.use('/api-docs',swaggerUi.serve,swaggerUi.setup(specification));
  app.use('/dashboard',express.static(publicRoot));
  app.use((_req,res)=>res.status(404).json({error:{code:'NOT_FOUND',message:'Unknown route. See /api-docs.'}}));
  app.use((error:unknown,_req:Request,res:Response,_next:NextFunction)=>{
    const known=error instanceof InsightsError;
    res.status(known?error.status:500).json({error:{code:known?error.code:'INTERNAL_ERROR',message:known?error.message:'Unexpected server error.'}});
  });
  return app;
}

// Serverless-compatible Express entry point; standalone server remains in server.ts.
export default createApp();
