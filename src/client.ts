import { InsightsError } from './insights.ts';

type Variables = Record<string, unknown>;
export function createClient(fetcher: typeof fetch = fetch, clock = Date.now) {
  const memory = new Map<string, { value: Record<string, unknown>; expires: number }>();
  const inflight = new Map<string, Promise<Record<string, unknown>>>();
  async function execute(document: string, variables: Variables = {}) {
    const key = JSON.stringify([document,variables]);
    const cached = memory.get(key);
    if (cached && cached.expires > clock()) return cached.value;
    const existing = inflight.get(key);
    if (existing) return existing;
    const task = (async () => {
      let response: Response;
      try {
        response = await fetcher('https://leetcode.com/graphql', {
          method: 'POST',
          headers: {'content-type':'application/json','referer':'https://leetcode.com/'},
          body: JSON.stringify({query:document,variables}),
          signal: AbortSignal.timeout(8000)
        });
      } catch (e) {
        if (e instanceof Error && ['TimeoutError','AbortError'].includes(e.name)) throw new InsightsError(504,'UPSTREAM_TIMEOUT','LeetCode took too long to respond.');
        throw new InsightsError(502,'UPSTREAM_UNAVAILABLE','Could not connect to LeetCode.');
      }
      if (!response.ok) throw new InsightsError(502,'UPSTREAM_UNAVAILABLE','LeetCode returned an unsuccessful response.');
      const payload = await response.json().catch(() => null);
      if (!payload?.data || payload.errors?.length || typeof payload.data !== 'object') {
        throw new InsightsError(502,'UPSTREAM_INVALID','LeetCode returned incomplete data.');
      }
      if (memory.size >= 250) memory.delete(memory.keys().next().value!);
      memory.set(key,{value:payload.data,expires:clock()+300000});
      return payload.data as Record<string, unknown>;
    })().finally(()=>inflight.delete(key));
    inflight.set(key,task);
    return task;
  }
  return { execute };
}
