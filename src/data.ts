import { createClient } from './client.ts';
import { InsightsError, validateUsername } from './insights.ts';

const META = 'title titleSlug difficulty questionFrontendId isPaidOnly topicTags { name slug }';
const queries = {
  profile: 'query Profile($username:String!){ matchedUser(username:$username){ username profile { realName userAvatar ranking reputation aboutMe countryName company school skillTags } githubUrl linkedinUrl } }',
  badges: 'query Badges($username:String!){ matchedUser(username:$username){ badges { id displayName icon creationDate } activeBadge { id displayName icon } } }',
  skills: 'query Skills($username:String!){ matchedUser(username:$username){ tagProblemCounts { fundamental { tagName tagSlug problemsSolved } intermediate { tagName tagSlug problemsSolved } advanced { tagName tagSlug problemsSolved } } } }',
  languages: 'query Languages($username:String!){ matchedUser(username:$username){ languageProblemCount { languageName problemsSolved } } }',
  calendar: 'query Calendar($username:String!){ matchedUser(username:$username){ submissionCalendar } }',
  contest: 'query Contests($username:String!){ userContestRanking(username:$username){ attendedContestsCount rating globalRanking totalParticipants topPercentage } userContestRankingHistory(username:$username){ attended rating ranking problemsSolved totalProblems contest { title startTime } } }',
  submissions: 'query Submissions($username:String!,$limit:Int){ recentSubmissionList(username:$username,limit:$limit){ title titleSlug timestamp statusDisplay lang } }',
  accepted: 'query Accepted($username:String!,$limit:Int){ recentAcSubmissionList(username:$username,limit:$limit){ title titleSlug timestamp } }',
  daily: 'query Daily{ activeDailyCodingChallengeQuestion{ date link question { '+META+' } } }',
  problem: 'query Problem($slug:String!){ question(titleSlug:$slug){ '+META+' } }',
  problems: 'query Catalog($categorySlug:String,$limit:Int,$skip:Int,$filters:QuestionListFilterInput){ questionList(categorySlug:$categorySlug,limit:$limit,skip:$skip,filters:$filters){ totalNum data { '+META+' acRate } } }',
  tags: 'query Tags{ questionTopicTags { edges { node { name slug } } } }'
} as const;

export function intParam(value: unknown, fallback: number, min: number, max: number) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) throw new InsightsError(400,'INVALID_PARAMETER','Expected a whole number.');
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n<min || n>max) throw new InsightsError(400,'INVALID_PARAMETER','Number is outside the allowed range.');
  return n;
}
export function slugParam(value: unknown) {
  if(typeof value!=='string' || !/^[a-z0-9-]{1,120}$/.test(value)) throw new InsightsError(400,'INVALID_SLUG','Enter a valid problem slug.');
  return value;
}
type Client = ReturnType<typeof createClient>;
export function createData(client: Client) {
  async function userBlock(name: 'profile'|'badges'|'skills'|'languages'|'calendar', username: string) {
    const response = await client.execute(queries[name], {username:validateUsername(username)});
    if (response.matchedUser === null) throw new InsightsError(404,'USER_NOT_FOUND','LeetCode user not found.');
    if (!response.matchedUser) throw new InsightsError(502,'UPSTREAM_INVALID','Profile data is missing.');
    return response.matchedUser;
  }
  return {
    userBlock,
    async contests(username: string) {return client.execute(queries.contest,{username:validateUsername(username)});},
    async submissions(username: string, limit: unknown, accepted=false) {
      const result=await client.execute(accepted?queries.accepted:queries.submissions,{username:validateUsername(username),limit:intParam(limit,20,1,50)});
      return {submissions:result[accepted?'recentAcSubmissionList':'recentSubmissionList']};
    },
    async daily(){return client.execute(queries.daily);},
    async problem(slug: unknown){
      const result=await client.execute(queries.problem,{slug:slugParam(slug)});
      if(result.question===null)throw new InsightsError(404,'PROBLEM_NOT_FOUND','Problem not found.');
      return result;
    },
    async problems(q: Record<string,unknown>){
      const filters: Record<string,unknown>={};
      if(q.difficulty!==undefined){
        if(typeof q.difficulty!=='string'||!['EASY','MEDIUM','HARD'].includes(q.difficulty.toUpperCase()))throw new InsightsError(400,'INVALID_DIFFICULTY','Choose EASY, MEDIUM or HARD.');
        filters.difficulty=q.difficulty.toUpperCase();
      }
      if(q.tags!==undefined){
        if(typeof q.tags!=='string')throw new InsightsError(400,'INVALID_TAGS','Choose comma-separated tags.');
        const tags=q.tags.split(',').map(slugParam);if(tags.length>5)throw new InsightsError(400,'INVALID_TAGS','Choose up to five tags.');
        filters.tags=tags;
      }
      return client.execute(queries.problems,{categorySlug:'',limit:intParam(q.limit,20,1,100),skip:intParam(q.skip,0,0,10000),filters});
    },
    async tags(){return client.execute(queries.tags);}
  };
}
