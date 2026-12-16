import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * What one request spent and where, reported to the browser in a `Server-Timing` header so
 * the loading screen can say something true (docs/DESIGN-VALUES.md "The gatehouse"):
 *
 *   fn    the whole handler, identity included
 *   db    of that, the time inside Data API calls
 *   wake  of that, the time spent waiting for a paused cluster to resume
 *   cold  present when this was the container's first request
 *
 * The clock is carried in an AsyncLocalStorage, so the Data API client can add to it from
 * its middleware without any handler passing it down.
 */
interface Clock {
  db: number;
  wake: number;
}

const clocks = new AsyncLocalStorage<Clock>();
let served = 0;

/** Time inside one Data API command, waits included. Outside a request it is dropped. */
export function recordDb(ms: number): void {
  const clock = clocks.getStore();
  if (clock) clock.db += ms;
}

/** Time one command spent waiting on a resuming cluster. */
export function recordWake(ms: number): void {
  const clock = clocks.getStore();
  if (clock) clock.wake += ms;
}

export function serverTiming(fn: number, clock: Clock, cold: boolean): string {
  const parts = [`fn;dur=${Math.round(fn)}`, `db;dur=${Math.round(clock.db)}`];
  if (clock.wake > 0) parts.push(`wake;dur=${Math.round(clock.wake)}`);
  if (cold) parts.push('cold');
  return parts.join(', ');
}

/** Run a request under a clock and put what it read on the response. */
export async function timed<T extends { headers?: Record<string, boolean | number | string> }>(
  run: () => Promise<T>,
): Promise<T> {
  const cold = served === 0;
  served += 1;
  const clock: Clock = { db: 0, wake: 0 };
  const started = Date.now();
  const result = await clocks.run(clock, run);
  return {
    ...result,
    headers: {
      ...result.headers,
      'server-timing': serverTiming(Date.now() - started, clock, cold),
    },
  };
}
