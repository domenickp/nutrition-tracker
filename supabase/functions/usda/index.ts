// Supabase Edge Function: USDA FoodData Central proxy. JWT is verified by the platform
// (verify_jwt = true in supabase/config.toml). The API key lives in env USDA_API_KEY.
import { normalizeFoodDetail, normalizeSearchFood, type UsdaFood } from './normalize.ts';
import { redactKey, usdaFailure, type UsdaFailure } from './upstream.ts';
import { filterAndRank, mergeFoods, queryWords, searchBody, wildcardQuery } from './search.ts';

const USDA_BASE = 'https://api.nal.usda.gov/fdc/v1';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const apiKey = Deno.env.get('USDA_API_KEY');
  if (!apiKey) return json({ error: 'USDA_API_KEY is not configured' }, 500);

  const url = new URL(req.url);
  const op = url.searchParams.get('op');

  // POST, not GET: USDA's gateway returns intermittent bare nginx 400s for GET searches that
  // carry a dataType query param. The key stays in the URL (redacted in logs); the body has none.
  const searchRequest = (
    query: string,
    dataType: string[],
    requireAll: boolean,
  ): { target: string; init: RequestInit } => ({
    target: `${USDA_BASE}/foods/search?${new URLSearchParams({ api_key: apiKey })}`,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(searchBody(query, dataType, requireAll)),
    },
  });

  // Single upstream call: data on success, or the status (null = network error/timeout) and a
  // short body excerpt on failure. 10 s timeout so a hung USDA call can't hold the function.
  const callUsda = async (
    target: string,
    init: RequestInit = {},
  ): Promise<{ data: any } | { failure: UsdaFailure }> => {
    try {
      const res = await fetch(target, { ...init, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        return { failure: { status: res.status, detail: body.slice(0, 200) } };
      }
      return { data: await res.json() };
    } catch (e) {
      return { failure: { status: null, detail: e instanceof Error ? e.name : String(e) } };
    }
  };

  const fail = (opName: string, failures: UsdaFailure[]): Response => {
    for (const f of failures) {
      console.error(`usda ${opName} failed: status=${f.status ?? 'none'} detail=${redactKey(f.detail ?? '', apiKey)}`);
    }
    const { status, error } = usdaFailure(failures);
    return json({ error }, status);
  };

  type Fetched = { foods: UsdaFood[] } | { failure: UsdaFailure };

  // One page of generic (Foundation/SR Legacy) and one of Branded, so Branded can't crowd
  // out generic foods. Returns the failure when a call fails.
  const fetchFoods = async (req: { target: string; init: RequestInit }): Promise<Fetched> => {
    const r = await callUsda(req.target, req.init);
    if ('failure' in r) return r;
    return { foods: (r.data.foods ?? []).map(normalizeSearchFood) };
  };

  // Failures only when both calls fail; one failing side still returns the other's results.
  const searchBoth = async (
    query: string,
    requireAll: boolean,
  ): Promise<{ foods: UsdaFood[] } | { failures: UsdaFailure[] }> => {
    const [generic, branded] = await Promise.all([
      fetchFoods(searchRequest(query, ['Foundation', 'SR Legacy'], requireAll)),
      fetchFoods(searchRequest(query, ['Branded'], requireAll)),
    ]);
    if ('failure' in generic && 'failure' in branded) {
      return { failures: [generic.failure, branded.failure] };
    }
    return {
      foods: mergeFoods('foods' in generic ? generic.foods : [], 'foods' in branded ? branded.foods : []),
    };
  };

  let target: string;
  if (op === 'search') {
    const q = (url.searchParams.get('q') ?? '').trim();
    if (queryWords(q).length === 0) return json({ error: 'Missing query parameter q' }, 400);
    // Partial words: `word*` prefixes, every word required; plain words are the fallback.
    const first = await searchBoth(wildcardQuery(q), true);
    if ('failures' in first) return fail('search', first.failures);
    let foods = filterAndRank(first.foods, q, 25);
    if (foods.length === 0) {
      const second = await searchBoth(q, false);
      if ('failures' in second) return fail('search', second.failures);
      foods = filterAndRank(second.foods, q, 25);
    }
    return json({ foods });
  } else if (op === 'food') {
    const raw = url.searchParams.get('fdcId') ?? '';
    if (!/^\d+$/.test(raw)) return json({ error: 'Missing or invalid fdcId' }, 400);
    target = `${USDA_BASE}/food/${raw}?${new URLSearchParams({ api_key: apiKey })}`;
  } else {
    return json({ error: 'Unknown or missing op (expected search or food)' }, 400);
  }

  const r = await callUsda(target);
  if ('failure' in r) return fail('food', [r.failure]);
  return json(normalizeFoodDetail(r.data));
});
