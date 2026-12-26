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

const query = `query CodingInsights($username: String!) {
  allQuestionsCount { difficulty count }
  matchedUser(username: $username) {
    username
    profile { ranking }
    submitStats { acSubmissionNum { difficulty count submissions } totalSubmissionNum { difficulty count submissions } }
    submissionCalendar
  }
}`;

type Count = { difficulty: string; count: number; submissions?: number };
type Profile = {
  username: string;
  profile: { ranking: number | null };
  submitStats: { acSubmissionNum: Count[]; totalSubmissionNum: Count[] };
  submissionCalendar: string;
};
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

export function calendarStats(raw: string, now = Date.now()) {
  const today = Math.floor(now / day);
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new InsightsError(502, 'INVALID_UPSTREAM', 'LeetCode returned invalid activity data.'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new InsightsError(502, 'INVALID_UPSTREAM', 'LeetCode returned invalid activity data.');
  }
  const daily = new Map<number, number>();
  for (const [timestamp, submissions] of Object.entries(parsed)) {
    const seconds = Number(timestamp);
    if (!Number.isFinite(seconds) || typeof submissions !== 'number' || !Number.isFinite(submissions) || submissions <= 0) continue;
    const date = Math.floor(seconds * 1000 / day);
    if (date > today) continue;
    daily.set(date, (daily.get(date) ?? 0) + submissions);
  }
  const days = [...daily.keys()].sort((a, b) => a - b);
  let longest = 0, sequence = 0, last = -Infinity;
  for (const date of days) {
    sequence = date === last + 1 ? sequence + 1 : 1;
    longest = Math.max(longest, sequence);
    last = date;
  }
  const recent = days.filter(date => date >= today - 29);
  return {
    timezone: 'UTC',
    currentStreak: last === today || last === today - 1 ? sequence : 0,
    longestStreakInCalendar: longest,
    activeDaysLast30: recent.length,
    submissionsLast30: recent.reduce((sum, date) => sum + (daily.get(date) ?? 0), 0),
    activityLast30: Array.from({length: 30}, (_, index) => {
      const date = today - 29 + index;
      return { date: new Date(date * day).toISOString().slice(0, 10), submissions: daily.get(date) ?? 0 };
    }),
  };
}

export function summarize(payload: Payload, now = Date.now()) {
  if (!payload || !('matchedUser' in payload)) throw new InsightsError(502, 'INVALID_UPSTREAM', 'LeetCode returned an unexpected response.');
  const user = payload.matchedUser;
  if (user === null) throw new InsightsError(404, 'USER_NOT_FOUND', 'LeetCode user not found.');
  if (!Array.isArray(payload.allQuestionsCount) || !Array.isArray(user.submitStats?.acSubmissionNum) ||
      !Array.isArray(user.submitStats?.totalSubmissionNum) || typeof user.username !== 'string' ||
      typeof user.submissionCalendar !== 'string') throw new InsightsError(502, 'INVALID_UPSTREAM', 'LeetCode returned incomplete statistics.');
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
    activity: calendarStats(user.submissionCalendar, now),
  };
}

type Summary = ReturnType<typeof summarize>;
export function createInsightsService(fetcher: typeof fetch = fetch, now = Date.now) {
  const ttl = 5 * 60_000, maxEntries = 250;
  const cache = new Map<string, { expires: number; value: Summary }>();
  const pending = new Map<string, Promise<Summary>>();
  async function load(username: string): Promise<Summary> {
    const key = validateUsername(username).toLowerCase();
    const hit = cache.get(key);
    if (hit && hit.expires > now()) return hit.value;
    const running = pending.get(key);
    if (running) return running;
    async function request() {
      let result: Response;
      try {
        result = await fetcher('https://leetcode.com/graphql', {
          method: 'POST',
          headers: {'Content-Type': 'application/json', Referer: 'https://leetcode.com'},
          body: JSON.stringify({query, variables: {username}}),
          signal: AbortSignal.timeout(8000),
        });
      } catch (error) {
        if (error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name)) {
          throw new InsightsError(504, 'UPSTREAM_TIMEOUT', 'LeetCode took too long to respond. Try again.');
        }
        throw new InsightsError(502, 'UPSTREAM_UNAVAILABLE', 'Could not connect to LeetCode. Try again.');
      }
      if (!result.ok) throw new InsightsError(502, 'UPSTREAM_UNAVAILABLE', 'LeetCode is temporarily unavailable.');
      let body: { data?: Payload; errors?: unknown[] };
      try { body = await result.json(); } catch { throw new InsightsError(502, 'INVALID_UPSTREAM', 'LeetCode returned a non-JSON response.'); }
      if (!body?.data || body.errors?.length) throw new InsightsError(502, 'INVALID_UPSTREAM', 'LeetCode could not complete the query.');
      const value = summarize(body.data, now());
      if (cache.size >= maxEntries) {
        const earliest = cache.keys().next().value;
        if (earliest !== undefined) cache.delete(earliest);
      }
      cache.set(key, {expires: now() + ttl, value});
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
