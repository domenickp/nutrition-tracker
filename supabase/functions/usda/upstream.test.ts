import { describe, expect, it } from 'vitest';
import { redactKey, usdaFailure } from './upstream.ts';

describe('usdaFailure', () => {
  it('maps 429 to 429 with a retry hint', () => {
    expect(usdaFailure({ status: 429 })).toEqual({
      status: 429,
      error: 'USDA rate limit reached (429). Try again in an hour.',
    });
  });
  it('maps 401 and 403 to 502 naming the key', () => {
    expect(usdaFailure({ status: 403 })).toEqual({
      status: 502,
      error: 'USDA rejected the API key (403). Check the USDA_API_KEY secret.',
    });
    expect(usdaFailure({ status: 401 }).error).toContain('(401)');
  });
  it('maps other HTTP statuses to 502 with the status', () => {
    expect(usdaFailure({ status: 500 })).toEqual({ status: 502, error: 'USDA request failed (500)' });
    expect(usdaFailure({ status: 404 }).error).toBe('USDA request failed (404)');
  });
  it('maps a timeout to 504', () => {
    expect(usdaFailure({ status: null, detail: 'TimeoutError' })).toEqual({
      status: 504,
      error: 'USDA did not respond (timeout)',
    });
  });
  it('maps other network errors to 502', () => {
    expect(usdaFailure({ status: null, detail: 'TypeError' })).toEqual({
      status: 502,
      error: 'USDA request failed (network error)',
    });
    expect(usdaFailure({ status: null }).status).toBe(502);
  });
  it('prefers 429, then 401/403, then HTTP status, then network', () => {
    const net = { status: null, detail: 'TimeoutError' };
    expect(usdaFailure([net, { status: 500 }, { status: 403 }, { status: 429 }]).status).toBe(429);
    expect(usdaFailure([net, { status: 500 }, { status: 403 }]).error).toContain('(403)');
    expect(usdaFailure([net, { status: 500 }]).error).toBe('USDA request failed (500)');
    expect(usdaFailure([net, net]).status).toBe(504);
  });
  it('handles an empty list', () => {
    expect(usdaFailure([]).status).toBe(502);
  });
});

describe('redactKey', () => {
  it('removes the key from urls and bodies', () => {
    const out = redactKey('GET https://x/y?api_key=SECRET&q=a body SECRET', 'SECRET');
    expect(out).not.toContain('SECRET');
    expect(out).toContain('q=a');
  });
  it('removes encoded keys and any api_key param', () => {
    expect(redactKey('?q=a%20b%2Bc%2F', 'a b+c/')).not.toContain('%2F');
    expect(redactKey('?api_key=other&x=1', 'SECRET')).toBe('?api_key=[redacted]&x=1');
  });
  it('leaves text alone without a key', () => {
    expect(redactKey('hello', undefined)).toBe('hello');
  });
});
