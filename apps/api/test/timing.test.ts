import { createApi, json, WAKING } from '../src/lib/http.js';
import { recordDb, recordWake, serverTiming, timed } from '../src/lib/timing.js';
import { fakeEvent } from './helpers/event.js';

describe('serverTiming', () => {
  it('names the handler and the database, the wake only when there was one, and a cold start', () => {
    expect(serverTiming(41.6, { db: 12.2, wake: 0 }, false)).toBe('fn;dur=42, db;dur=12');
    expect(serverTiming(15_000, { db: 14_900, wake: 14_000 }, true)).toBe(
      'fn;dur=15000, db;dur=14900, wake;dur=14000, cold',
    );
  });
});

describe('timed', () => {
  it('puts what the request recorded on its response and keeps the headers it had', async () => {
    const result = await timed(async () => {
      recordDb(30);
      recordWake(20);
      await Promise.resolve();
      recordDb(5);
      return json(200, {});
    });
    expect(result.headers?.['cache-control']).toBe('no-store');
    expect(result.headers?.['server-timing']).toMatch(/^fn;dur=\d+, db;dur=35, wake;dur=20/);
  });

  it('keeps two requests apart, and drops a record made outside any request', async () => {
    recordDb(999);
    const [a, b] = await Promise.all([
      timed(async () => {
        recordDb(1);
        return json(200, {});
      }),
      timed(async () => {
        recordDb(2);
        return json(200, {});
      }),
    ]);
    expect(a.headers?.['server-timing']).toContain('db;dur=1');
    expect(b.headers?.['server-timing']).toContain('db;dur=2');
  });
});

describe('a handler', () => {
  const identify = { member: async () => ({}) };

  it('carries Server-Timing on every answer, errors included', async () => {
    const api = createApi({
      service: 'test',
      identify,
      routes: { 'GET /api/ok': async () => json(200, {}) },
    });
    const ok = await api(fakeEvent({ method: 'GET', route: '/api/ok' }));
    expect(ok.headers?.['server-timing']).toMatch(/^fn;dur=\d+, db;dur=0/);
    const missing = await api(fakeEvent({ method: 'GET', route: '/api/nope' }));
    expect(missing.statusCode).toBe(404);
    expect(missing.headers?.['server-timing']).toMatch(/^fn;dur=/);
  });

  it('answers 503 waking, not 500, when the cluster outlasts its patience', async () => {
    const api = createApi({
      service: 'test',
      identify,
      routes: {
        'GET /api/slow': async () => {
          throw Object.assign(new Error('resuming'), { name: 'DatabaseResumingException' });
        },
      },
    });
    const res = await api(fakeEvent({ method: 'GET', route: '/api/slow' }));
    expect(res.statusCode).toBe(503);
    expect(JSON.parse(res.body ?? '{}')).toMatchObject({ error: WAKING });
  });
});
