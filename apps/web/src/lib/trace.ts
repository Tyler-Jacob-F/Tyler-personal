import { useEffect, useSyncExternalStore } from 'react';

/**
 * What the browser knows about its own requests, kept for the gatehouse
 * (docs/DESIGN-VALUES.md "The gatehouse"): the typed fetch reports every request here as it
 * leaves and as it returns, with the API's `Server-Timing` header read into numbers, and
 * every `Loading` on screen says it is waiting. Nothing here is guessed; what the loading
 * screen says about a request comes from this file.
 */
export interface ServerTiming {
  /** The whole handler, identity included. */
  fn?: number;
  /** Of `fn`, the time inside database calls. */
  db?: number;
  /** Of `db`, the time spent waiting for the paused cluster to resume. */
  wake?: number;
  /** The function's container started for this request. */
  cold: boolean;
}

export interface RequestTrace {
  id: number;
  method: string;
  path: string;
  startedAt: number;
  endedAt?: number;
  /** 0 when the request never got an answer. */
  status?: number;
  /** The API's error code, when it sent one (`waking`, `forbidden`, ...). */
  code?: string;
  /** Absent when no function ran: the gateway or the network answered. */
  server?: ServerTiming;
}

export interface TraceState {
  /** The most recent requests, oldest first. */
  requests: RequestTrace[];
  /** How many `Loading` lines are on screen. */
  waiting: number;
  /** When the first of them appeared. */
  waitingSince: number | null;
}

const KEPT = 30;
const empty: TraceState = { requests: [], waiting: 0, waitingSince: null };

let state = empty;
let nextId = 1;
const listeners = new Set<() => void>();

function set(next: TraceState) {
  state = next;
  listeners.forEach((listener) => listener());
}

/** For the code that is not a component (lib/gatehouse-episode.ts). */
export function subscribeTrace(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getTrace = () => state;

export function useTrace(): TraceState {
  return useSyncExternalStore(subscribeTrace, getTrace, getTrace);
}

/** For tests: forget everything. */
export function resetTrace() {
  nextId = 1;
  handedOver = null;
  set(empty);
}

export function beginRequest(method: string, path: string, now = Date.now()): number {
  const id = nextId++;
  const requests = [...state.requests, { id, method, path, startedAt: now }].slice(-KEPT);
  set({ ...state, requests });
  return id;
}

export function endRequest(
  id: number,
  result: { status: number; code?: string; server?: ServerTiming },
  now = Date.now(),
) {
  set({
    ...state,
    requests: state.requests.map((r) => (r.id === id ? { ...r, ...result, endedAt: now } : r)),
  });
}

/** One `Loading` handing over to the next within this long is still the same wait. */
const SAME_WAIT_MS = 200;
let handedOver: { since: number; at: number } | null = null;

/** Called by `Loading`: this screen is waiting for as long as the component is mounted. */
export function useWaiting() {
  useEffect(() => {
    const now = Date.now();
    const resumed = handedOver && now - handedOver.at < SAME_WAIT_MS ? handedOver.since : now;
    set({ ...state, waiting: state.waiting + 1, waitingSince: state.waitingSince ?? resumed });
    return () => {
      const left = Math.max(0, state.waiting - 1);
      if (left === 0 && state.waitingSince !== null) {
        handedOver = { since: state.waitingSince, at: Date.now() };
      }
      set({ ...state, waiting: left, waitingSince: left === 0 ? null : state.waitingSince });
    };
  }, []);
}

/** `fn;dur=41, db;dur=30, wake;dur=20, cold` into numbers; null when the header is absent. */
export function parseServerTiming(header: string | null | undefined): ServerTiming | undefined {
  if (!header) return undefined;
  const timing: ServerTiming = { cold: false };
  for (const entry of header.split(',')) {
    const [name = '', ...params] = entry.trim().split(';');
    const dur = params.map((p) => p.trim()).find((p) => p.startsWith('dur='));
    const ms = dur ? Number(dur.slice(4)) : NaN;
    if (name === 'cold') timing.cold = true;
    else if ((name === 'fn' || name === 'db' || name === 'wake') && Number.isFinite(ms)) {
      timing[name] = ms;
    }
  }
  return timing;
}

/** Where a finished request's time went. `outside` is everything that was not the handler. */
export interface Breakdown {
  total: number;
  /** Network, CloudFront, API Gateway, an authorizer, a cold start: total less the handler. */
  outside: number;
  /** The handler's own time, database excluded. Absent when no function reported. */
  handler?: number;
  database?: number;
  wake?: number;
  cold: boolean;
}

export function breakdown(request: RequestTrace): Breakdown | null {
  if (request.endedAt === undefined) return null;
  const total = Math.max(0, request.endedAt - request.startedAt);
  const fn = request.server?.fn;
  if (fn === undefined) return { total, outside: total, cold: false };
  const database = Math.min(request.server?.db ?? 0, fn);
  return {
    total,
    outside: Math.max(0, total - fn),
    handler: Math.max(0, fn - database),
    database,
    wake: request.server?.wake,
    cold: request.server?.cold ?? false,
  };
}

/** 412 ms, 14.8 s. */
export function formatMs(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** One line of fact about a finished request, for the note under a line of narration. */
export function summarize(request: RequestTrace): string {
  const parts = breakdown(request);
  const name = `${request.method} ${request.path}`;
  if (!parts) return `${name} · in flight`;
  if (request.status === 0) return `${name} · no answer after ${formatMs(parts.total)}`;
  const out = [`${name} · ${request.status} in ${formatMs(parts.total)}`];
  if (parts.handler === undefined) {
    out.push('answered before any function ran');
    return out.join(' · ');
  }
  out.push(`network and gateway ${formatMs(parts.outside)}`);
  out.push(`function ${formatMs(parts.handler)}${parts.cold ? ' (cold start)' : ''}`);
  const woke = parts.wake ? `, ${formatMs(parts.wake)} of it waking` : '';
  out.push(`database ${formatMs(parts.database ?? 0)}${woke}`);
  return out.join(' · ');
}

/** Milliseconds from navigation to the shell's HTML, when the browser will say. */
export function shellMs(): number | null {
  const [entry] =
    typeof performance.getEntriesByType === 'function'
      ? (performance.getEntriesByType('navigation') as PerformanceNavigationTiming[])
      : [];
  return entry && entry.responseEnd > 0 ? entry.responseEnd : null;
}

/** After this long with no answer, the wait is most likely the database resuming. */
const PROBABLY_WAKING_MS = 2_000;

export type Reach = 'reached' | 'active' | 'ahead' | 'skipped';

export interface Station {
  /** What it is. */
  name: string;
  /** What the story calls it. */
  room: string;
  reach: Reach;
  figure: string;
}

/**
 * The stations a request passes, with what is known about each. In flight only the
 * browser's own clock is known, so one station is marked as where the request probably is
 * (and says "probably"); when the answer is back, every figure is the measured one.
 */
export function stations(request: RequestTrace | undefined, now: number): Station[] {
  const names: Array<[string, string]> = [
    ['Browser', 'you'],
    ['CloudFront · API Gateway', 'the road and the gate'],
    ['Lambda', 'the porter'],
    ['Aurora', 'the undercroft'],
  ];
  const build = (reaches: Reach[], figures: string[]): Station[] =>
    names.map(([name, room], i) => ({ name, room, reach: reaches[i]!, figure: figures[i]! }));

  if (!request) return build(['ahead', 'ahead', 'ahead', 'ahead'], ['', '', '', '']);
  const parts = breakdown(request);
  if (!parts) {
    const elapsed = Math.max(0, now - request.startedAt);
    const waking = elapsed >= PROBABLY_WAKING_MS;
    return build(
      [
        'reached',
        waking ? 'reached' : 'active',
        waking ? 'reached' : 'ahead',
        waking ? 'active' : 'ahead',
      ],
      [formatMs(elapsed), waking ? '' : 'in flight', '', waking ? 'waking, probably' : ''],
    );
  }
  if (parts.handler === undefined) {
    return build(
      ['reached', 'reached', 'skipped', 'skipped'],
      [
        formatMs(parts.total),
        request.status === 0 ? 'no answer' : `answered ${request.status}`,
        'not reached',
        'not reached',
      ],
    );
  }
  const database = parts.database ?? 0;
  return build(
    ['reached', 'reached', 'reached', database > 0 ? 'reached' : 'skipped'],
    [
      `${request.status} in ${formatMs(parts.total)}`,
      formatMs(parts.outside),
      `${formatMs(parts.handler)}${parts.cold ? ' · cold start' : ''}`,
      database > 0
        ? `${formatMs(database)}${parts.wake ? ` · woke in ${formatMs(parts.wake)}` : ''}`
        : 'not asked',
    ],
  );
}
