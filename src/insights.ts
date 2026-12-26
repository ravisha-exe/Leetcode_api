/** Public LeetCode analytics; no account credentials or private submissions. */
export class InsightsError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const query = `query CodingInsights($username: String!, $year: Int!) {
  allQuestionsCount { difficulty count }
  matchedUser(username: $username) {
    username
    profile { ranking }
    submitStats { acSubmissionNum { difficulty count submissions } totalSubmissionNum { difficulty count submissions } }
    userCalendar(year: $year) { activeYears streak totalActiveDays submissionCalendar }
  }
}`;

type Count = { difficulty: string; count: number; submissions?: number };
type Profile = {
  username: string;
  profile: { ranking: number | null };
  submitStats: { acSubmissionNum: Count[]; totalSubmissionNum: Count[] };
  userCalendar: AnnualCalendar | null;
};
type AnnualCalendar = { activeYears: number[]; streak: number; totalActiveDays: number; submissionCalendar: string };
type Payload = { allQuestionsCount: Count[]; matchedUser: Profile | null };
const difficulties = ['Easy', 'Medium', 'Hard'] as const;
const day = 86_400_000;

export function validateUsername(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,50}$/.test(value)) {
    throw new InsightsError(400, 'INVALID_USERNAME', 'Enter a valid LeetCode username (1–50 letters, numbers, underscores or hyphens).');
  }
  return value;
}

export function validateCompare(value: unknown): string[] {
  if (typeof value !== 'string') throw new InsightsError(400, 'INVALID_USERS', 'Provide 2 or 3 comma-separated usernames.');
  const users = value.split(',').map(name => validateUsername(name.trim()));
  const unique = new Set(users.map(name => name.toLowerCase()));
  if (users.length < 2 || users.length > 3 || unique.size !== users.length) {
    throw new InsightsError(400, 'INVALID_USERS', 'Provide 2 or 3 distinct usernames.');
  }
  return users;
}

function count(items: Count[], difficulty: string, field: 'count' | 'submissions' = 'count'): number {
  const value = items.find(item => item.difficulty.toLowerCase() === difficulty.toLowerCase())?.[field];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new InsightsError(502, 'INVALID_UPSTREAM', 'LeetCode returned incomplete statistics.');
  }
  return value;
}
function percentage(n: number, total: number): number | null {
  return total > 0 ? Math.round(10000 * n / total) / 100 : null;
}

const invalidCalendar = () => new InsightsError(502, 'INVALID_UPSTREAM', 'LeetCode returned incomplete or inconsistent activity data. Try again later.');
const isoDay = (date: number) => new Date(date * day).toISOString().slice(0, 10);
function parseCalendar(raw: string): Map<number, number> {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw invalidCalendar(); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw invalidCalendar();
  const daily = new Map<number, number>();
  for (const [timestamp, submissions] of Object.entries(parsed)) {
    const seconds = Number(timestamp);
    if (!/^\d+$/.test(timestamp) || !Number.isSafeInteger(seconds) || seconds < 0 ||
        typeof submissions !== 'number' || !Number.isSafeInteger(submissions) || submissions < 0) throw invalidCalendar();
    if (!submissions) continue;
    const date = Math.floor(seconds * 1000 / day);
    if (!Number.isFinite(new Date(date * day).getTime())) throw invalidCalendar();
    daily.set(date, (daily.get(date) ?? 0) + submissions);
  }
  return daily;
}
function checkedYears(calendar: AnnualCalendar, currentYear: number): number[] {
  if (!calendar || !Array.isArray(calendar.activeYears) ||
      calendar.activeYears.some(year => !Number.isInteger(year) || year < 2010 || year > currentYear) ||
      !Number.isSafeInteger(calendar.streak) || calendar.streak < 0 ||
      !Number.isSafeInteger(calendar.totalActiveDays) || calendar.totalActiveDays < 0 ||
      typeof calendar.submissionCalendar !== 'string') throw invalidCalendar();
  return [...new Set(calendar.activeYears)].sort((a,b) => a-b);
}
function checkedAnnual(calendar: AnnualCalendar, year: number, currentYear: number): Map<number, number> {
  checkedYears(calendar, currentYear);
  const dates = parseCalendar(calendar.submissionCalendar);
  if (dates.size !== calendar.totalActiveDays || [...dates.keys()].some(date => new Date(date * day).getUTCFullYear() !== year)) throw invalidCalendar();
  return dates;
}
export function calendarStats(raw: string | string[], now = Date.now()) {
  const today = Math.floor(now / day);
  const daily = new Map<number, number>();
  for (const calendar of typeof raw === 'string' ? [raw] : raw) {
    for (const [date, submissions] of parseCalendar(calendar)) {
      if (date > today) continue;
      // Annual calendars are disjoint. Using the maximum is safe for overlapping snapshots.
      daily.set(date, Math.max(daily.get(date) ?? 0, submissions));
    }
  }
  const days = [...daily.keys()].sort((a,b) => a-b);
  let longest = 0, sequence = 0, last = -Infinity;
  for (const date of days) {
    sequence = date === last + 1 ? sequence + 1 : 1;
    longest = Math.max(longest, sequence);
    last = date;
  }
  const recent = days.filter(date => date >= today - 29);
  return {
    timezone: 'UTC',
    asOfDate: isoDay(today),
    fetchedAt: new Date(now).toISOString(),
    currentStreak: last === today || last === today - 1 ? sequence : 0,
    longestStreakInCalendar: longest,
    todayActive: daily.has(today),
    firstActiveDate: days.length ? isoDay(days[0]) : null,
    lastActiveDate: days.length ? isoDay(last) : null,
    totalActiveDays: days.length,
    totalSubmissions: days.reduce((sum,date) => sum + daily.get(date)!, 0),
    activeYears: [...new Set(days.map(date => new Date(date * day).getUTCFullYear()))],
    activityAllTime: days.map(date => ({date:isoDay(date),submissions:daily.get(date)!})),
    activeDaysLast30: recent.length,
    submissionsLast30: recent.reduce((sum,date) => sum + daily.get(date)!,0),
    activityLast30: Array.from({length:30},(_,index) => {
      const date = today - 29 + index;
      return {date:isoDay(date),submissions:daily.get(date) ?? 0};
    }),
  };
}
export function summarize(payload: Payload, now = Date.now(), history: Record<number, AnnualCalendar> = {}, calendarUnavailable = false) {
  if (!payload || !('matchedUser' in payload)) throw new InsightsError(502, 'INVALID_UPSTREAM', 'LeetCode returned an unexpected response.');
  const user = payload.matchedUser;
  if (user === null) throw new InsightsError(404, 'USER_NOT_FOUND', 'LeetCode user not found.');
  if (!Array.isArray(payload.allQuestionsCount) || !Array.isArray(user.submitStats?.acSubmissionNum) ||
      !Array.isArray(user.submitStats?.totalSubmissionNum) || typeof user.username !== 'string' ||
      (!calendarUnavailable && !user.userCalendar)) throw new InsightsError(502, 'INVALID_UPSTREAM', 'LeetCode returned incomplete statistics.');
  const currentYear = new Date(now).getUTCFullYear();
  function completeActivity(calendar: AnnualCalendar) {
    const years=checkedYears(calendar,currentYear);
    const current=checkedAnnual(calendar,currentYear,currentYear);
    if ([...current.keys()].some(date=>date>Math.floor(now/day))) throw invalidCalendar();
    const calendars=[calendar.submissionCalendar];
    for(const year of years){
      if(year===currentYear)continue;
      const annual=history[year];
      if(!checkedAnnual(annual,year,currentYear).size)throw invalidCalendar();
      calendars.push(annual.submissionCalendar);
    }
    const activity=calendarStats(calendars,now);
    if(activity.totalActiveDays<calendar.totalActiveDays)throw invalidCalendar();
    return {...activity,calendarYear:currentYear,leetCodeCalendarStreak:calendar.streak,leetCodeCalendarActiveDays:calendar.totalActiveDays,historyComplete:true,unavailableReason:null};
  }
  const activity=calendarUnavailable ? {
    timezone:'UTC',asOfDate:isoDay(Math.floor(now/day)),fetchedAt:new Date(now).toISOString(),
    currentStreak:null,longestStreakInCalendar:null,todayActive:null,firstActiveDate:null,lastActiveDate:null,
    totalActiveDays:null,totalSubmissions:null,activeYears:[],activityAllTime:[],activeDaysLast30:null,submissionsLast30:null,activityLast30:[],
    calendarYear:currentYear,leetCodeCalendarStreak:null,leetCodeCalendarActiveDays:null,historyComplete:false,unavailableReason:'CALENDAR_PRIVATE'
  } : completeActivity(user.userCalendar!);
  const accepted = user.submitStats.acSubmissionNum;
  const total = user.submitStats.totalSubmissionNum;
  const solved = count(accepted, 'All');
  const available = count(payload.allQuestionsCount, 'All');
  const breakdown = difficulties.map(difficulty => {
    const completed = count(accepted, difficulty);
    const questions = count(payload.allQuestionsCount, difficulty);
    return { difficulty, solved: completed, available: questions, completionPercent: percentage(completed, questions) };
  });
  return {
    username: user.username,
    ranking: user.profile?.ranking ?? null,
    solved, available, completionPercent: percentage(solved, available),
    acceptanceRate: percentage(count(accepted, 'All', 'submissions'), count(total, 'All', 'submissions')),
    breakdown,
    activity,
  };
}

type Summary = ReturnType<typeof summarize>;
export function createInsightsService(fetcher: typeof fetch = fetch, now = Date.now) {
  const ttl = 60_000, maxEntries = 250;
  const cache = new Map<string, { expires: number; value: Summary }>();
  const pending = new Map<string, Promise<Summary>>();
  async function load(username: string): Promise<Summary> {
    const key = validateUsername(username).toLowerCase();
    const hit = cache.get(key);
    if (hit && hit.expires > now()) return hit.value;
    const running = pending.get(key);
    if (running) return running;
    async function execute(document: string, variables: Record<string, unknown>, allowPrivateCalendar = false) {
      let result: Response;
      try {
        result = await fetcher('https://leetcode.com/graphql', {
          method: 'POST',
          headers: {'Content-Type': 'application/json', Referer: 'https://leetcode.com'},
          body: JSON.stringify({query: document, variables}),
          signal: AbortSignal.timeout(8000),
        });
      } catch (error) {
        if (error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name)) {
          throw new InsightsError(504, 'UPSTREAM_TIMEOUT', 'LeetCode took too long to respond. Try again.');
        }
        throw new InsightsError(502, 'UPSTREAM_UNAVAILABLE', 'Could not connect to LeetCode. Try again.');
      }
      if (!result.ok) throw new InsightsError(502, 'UPSTREAM_UNAVAILABLE', 'LeetCode is temporarily unavailable.');
      let body: { data?: unknown; errors?: {message?:string; path?:unknown[]}[] };
      try { body = await result.json(); } catch { throw new InsightsError(502, 'INVALID_UPSTREAM', 'LeetCode returned a non-JSON response.'); }
      const privateCalendar=allowPrivateCalendar && Boolean(body?.errors?.length) && body.errors!.every(e=>e.message==='no permission to check the calendar.' && Array.isArray(e.path) && e.path.join('.')==='matchedUser.userCalendar');
      if(!body?.data || (body.errors?.length && !privateCalendar))throw new InsightsError(502,'INVALID_UPSTREAM','LeetCode could not complete the query.');
      return {data:body.data,privateCalendar};
    }
    async function request() {
      const started = now();
      const year = new Date(started).getUTCFullYear();
      const initial = await execute(query,{username,year},true); let payload=initial.data as Payload;
      if(initial.privateCalendar && !payload?.matchedUser){
        // A non-null GraphQL field can null the entire user. Fetch only public summary fields.
        const basicQuery='query CodingBasic($username:String!){allQuestionsCount{difficulty count}matchedUser(username:$username){username profile{ranking}submitStats{acSubmissionNum{difficulty count submissions}totalSubmissionNum{difficulty count submissions}}}}';
        payload=(await execute(basicQuery,{username})).data as Payload;
      }
      if (payload?.matchedUser === null) throw new InsightsError(404,'USER_NOT_FOUND','LeetCode user not found.');
      if (!payload?.matchedUser || (!initial.privateCalendar && !payload.matchedUser.userCalendar)) throw invalidCalendar();
      const years = initial.privateCalendar ? [] : checkedYears(payload.matchedUser.userCalendar!,year).filter(y=>y!==year);
      const history: Record<number, AnnualCalendar> = {};
      if (years.length) {
        // Ask only for years LeetCode lists as active, in one batched public request.
        const fields = years.map(y => 'y'+y+':userCalendar(year:'+y+'){activeYears streak totalActiveDays submissionCalendar}').join(' ');
        const historical = (await execute('query CodingHistory($username:String!){matchedUser(username:$username){'+fields+'}}',{username})).data as {matchedUser?: Record<string,AnnualCalendar>};
        if (!historical?.matchedUser) throw invalidCalendar();
        for (const y of years) history[y] = historical.matchedUser['y'+y];
      }
      const value = summarize(payload,started,history,initial.privateCalendar);
      if (cache.size >= maxEntries) {
        const earliest = cache.keys().next().value;
        if (earliest !== undefined) cache.delete(earliest);
      }
      cache.set(key, {expires: Math.min(now() + ttl,(Math.floor(started/day)+1)*day), value});
      return value;
    }
    const promise = request().finally(() => pending.delete(key));
    pending.set(key, promise);
    return promise;
  }
  return {
    load,
    async compare(value: unknown) {
      const users = validateCompare(value);
      const profiles = await Promise.all(users.map(load));
      return { profiles, leadersBySolved: [...profiles].sort((a,b) => b.solved - a.solved).map(p => ({username:p.username, solved:p.solved})) };
    },
  };
}
