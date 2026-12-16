import { http, HttpResponse } from 'msw/http';
import { z } from 'zod';
import { createApiClient, isWaking } from '@/api/client';
import { retryWhileWaking } from '@/lib/query';
import { server } from '@/test/server';
import {
  beginRequest,
  breakdown,
  endRequest,
  formatMs,
  getTrace,
  parseServerTiming,
  type RequestTrace,
  resetTrace,
  stations,
  summarize,
} from '@/lib/trace';

beforeEach(() => resetTrace());

const request = (extra: Partial<RequestTrace>): RequestTrace => ({
  id: 1,
  method: 'GET',
  path: '/api/documents',
  startedAt: 0,
  ...extra,
});

describe('parseServerTiming', () => {
  it('reads the API header into numbers and ignores what it does not know', () => {
    expect(parseServerTiming('fn;dur=41, db;dur=30')).toEqual({ fn: 41, db: 30, cold: false });
    expect(parseServerTiming('fn;dur=15000, db;dur=14900, wake;dur=14000, cold')).toEqual({
      fn: 15000,
      db: 14900,
      wake: 14000,
      cold: true,
    });
    expect(parseServerTiming('cdn-cache;desc=HIT, fn;desc="x"')).toEqual({ cold: false });
    expect(parseServerTiming(null)).toBeUndefined();
  });
});

describe('breakdown and summarize', () => {
  it('splits a request into what was outside the handler, the handler and the database', () => {
    const woke = request({
      endedAt: 15_400,
      status: 200,
      server: { fn: 15_000, db: 14_900, wake: 14_000, cold: true },
    });
    expect(breakdown(woke)).toEqual({
      total: 15_400,
      outside: 400,
      handler: 100,
      database: 14_900,
      wake: 14_000,
      cold: true,
    });
    expect(summarize(woke)).toBe(
      'GET /api/documents · 200 in 15.4 s · network and gateway 400 ms · function 100 ms (cold start) · database 14.9 s, 14.0 s of it waking',
    );
  });

  it('says so when no function ran, when nothing answered, and when it is still out', () => {
    expect(summarize(request({ endedAt: 212, status: 401 }))).toBe(
      'GET /api/documents · 401 in 212 ms · answered before any function ran',
    );
    expect(summarize(request({ endedAt: 3_000, status: 0 }))).toBe(
      'GET /api/documents · no answer after 3.0 s',
    );
    expect(summarize(request({}))).toBe('GET /api/documents · in flight');
    expect(breakdown(request({}))).toBeNull();
  });

  it('formats a duration as a person would say it', () => {
    expect(formatMs(412.4)).toBe('412 ms');
    expect(formatMs(14_820)).toBe('14.8 s');
  });
});

describe('stations', () => {
  const reaches = (r: RequestTrace | undefined, now = 0) => stations(r, now).map((s) => s.reach);

  it('marks where a request in flight probably is, and says "probably"', () => {
    expect(reaches(undefined)).toEqual(['ahead', 'ahead', 'ahead', 'ahead']);
    expect(reaches(request({}), 500)).toEqual(['reached', 'active', 'ahead', 'ahead']);
    const waiting = stations(request({}), 6_000);
    expect(waiting.map((s) => s.reach)).toEqual(['reached', 'reached', 'reached', 'active']);
    expect(waiting[0]!.figure).toBe('6.0 s');
    expect(waiting[3]!.figure).toBe('waking, probably');
  });

  it('shows the measured figures once the answer is back', () => {
    const done = stations(
      request({
        endedAt: 15_400,
        status: 200,
        server: { fn: 15_000, db: 14_900, wake: 14_000, cold: false },
      }),
      0,
    );
    expect(done.map((s) => s.figure)).toEqual([
      '200 in 15.4 s',
      '400 ms',
      '100 ms',
      '14.9 s · woke in 14.0 s',
    ]);
    expect(reaches(request({ endedAt: 200, status: 401 }))).toEqual([
      'reached',
      'reached',
      'skipped',
      'skipped',
    ]);
  });
});

describe('the typed fetch', () => {
  const api = createApiClient(async () => 'token');

  it('reports every request as it leaves and as it returns, with the server timing', async () => {
    server.use(
      http.get('/api/thing', () =>
        HttpResponse.json({ ok: true }, { headers: { 'server-timing': 'fn;dur=12, db;dur=8' } }),
      ),
    );
    await api('/api/thing', { schema: z.object({ ok: z.boolean() }), query: { q: 'x' } });
    const [traced] = getTrace().requests;
    expect(traced).toMatchObject({
      method: 'GET',
      path: '/api/thing',
      status: 200,
      server: { fn: 12, db: 8, cold: false },
    });
    expect(traced!.endedAt).toBeGreaterThanOrEqual(traced!.startedAt);
  });

  it('records the code of a refusal, and knows a waking database from a failure', async () => {
    server.use(
      http.get('/api/slow', () =>
        HttpResponse.json({ error: 'waking', message: 'still waking' }, { status: 503 }),
      ),
      http.get('/api/nope', () =>
        HttpResponse.json({ error: 'forbidden', message: 'not allowed' }, { status: 403 }),
      ),
    );
    const waking = await api('/api/slow', { schema: z.unknown() }).catch((e: Error) => e);
    const refused = await api('/api/nope', { schema: z.unknown() }).catch((e: Error) => e);
    expect(getTrace().requests.map((r) => [r.status, r.code])).toEqual([
      [503, 'waking'],
      [403, 'forbidden'],
    ]);
    expect(isWaking(waking)).toBe(true);
    expect(isWaking(refused)).toBe(false);
    expect(retryWhileWaking(0, waking as Error)).toBe(true);
    expect(retryWhileWaking(4, waking as Error)).toBe(false);
    expect(retryWhileWaking(0, refused as Error)).toBe(false);
  });

  it('keeps only the most recent requests', () => {
    for (let i = 0; i < 40; i++) endRequest(beginRequest('GET', `/api/${i}`), { status: 200 });
    expect(getTrace().requests).toHaveLength(30);
    expect(getTrace().requests.at(-1)!.path).toBe('/api/39');
  });
});
