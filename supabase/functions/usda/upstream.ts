// Pure helpers for reporting USDA upstream failures (no Deno globals, so Vitest under Node can
// import this file).

// status null = no HTTP response (network error or timeout).
export type UsdaFailure = { status: number | null; detail?: string };

export type UsdaFailureResponse = { status: number; error: string };

function rank(f: UsdaFailure): number {
  if (f.status === 429) return 0;
  if (f.status === 401 || f.status === 403) return 1;
  if (f.status !== null) return 2;
  return 3;
}

// Picks the most informative failure (429, then 401/403, then any HTTP status, then network)
// and maps it to the status and message the function returns.
export function usdaFailure(failures: UsdaFailure | UsdaFailure[]): UsdaFailureResponse {
  const list = Array.isArray(failures) ? failures : [failures];
  if (list.length === 0) return { status: 502, error: 'USDA request failed' };
  const f = list.reduce((best, cur) => (rank(cur) < rank(best) ? cur : best));
  if (f.status === 429) {
    return { status: 429, error: 'USDA rate limit reached (429). Try again in an hour.' };
  }
  if (f.status === 401 || f.status === 403) {
    return {
      status: 502,
      error: `USDA rejected the API key (${f.status}). Check the USDA_API_KEY secret.`,
    };
  }
  if (f.status !== null) return { status: 502, error: `USDA request failed (${f.status})` };
  if (/timeout/i.test(f.detail ?? '')) return { status: 504, error: 'USDA did not respond (timeout)' };
  return { status: 502, error: 'USDA request failed (network error)' };
}

// Removes the API key from text before it is logged (raw and URL-encoded forms).
export function redactKey(text: string, key: string | undefined | null): string {
  let out = text.replace(/([?&]api_key=)[^&\s"']*/gi, '$1[redacted]');
  if (key) {
    for (const k of new Set([key, encodeURIComponent(key)])) out = out.split(k).join('[redacted]');
  }
  return out;
}
