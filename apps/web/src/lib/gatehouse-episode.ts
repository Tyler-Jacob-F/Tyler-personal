import { useSyncExternalStore } from 'react';
import { describe, factsFrom, type Line } from '@/lib/gatehouse';
import { getSession, print, returnToGate } from '@/lib/gatehouse-session';
import { NARRATION } from '@/lib/gatehouse-world';
import {
  formatMs,
  getTrace,
  type RequestTrace,
  shellMs,
  subscribeTrace,
  summarize,
} from '@/lib/trace';

/**
 * When the loading screen opens and closes, and what it says while it is up
 * (docs/DESIGN-VALUES.md "The gatehouse"). An episode is one wait: from the first `Loading`
 * on screen to the last one gone. This module watches lib/trace.ts and keeps the clock;
 * components/GatehouseHost.tsx only draws what it reports.
 *
 *   idle     nothing is up
 *   loading  the page is waiting and the narration is running
 *   done     the page is ready; an untouched gatehouse closes itself after a beat
 */
export type Phase = 'idle' | 'loading' | 'done';

export interface Episode {
  phase: Phase;
  /** The player did something, so the gatehouse stays up until they leave. */
  stay: boolean;
  /** The request the last line was about, kept on the trace strip while the player stays. */
  told?: RequestTrace;
}

/** A wait shorter than this never shows the gatehouse: a warm page stays a quiet page. */
export const OPEN_AFTER_MS = 1_500;
/** One `Loading` handing over to the next is still the same wait. */
export const SETTLE_MS = 150;
/** How long the last line stands before an untouched gatehouse gets out of the way. */
export const CLOSE_AFTER_MS = 1_200;
const TICK_MS = 250;

const idle: Episode = { phase: 'idle', stay: false };
let episode = idle;
const listeners = new Set<() => void>();

// The wait itself: when it began, whether the visitor put the gatehouse away during it.
let running = false;
let start = 0;
let dismissed = false;
let stirred = 0;
let arrived = false;
const retold = new Set<number>();

type Timer = ReturnType<typeof setTimeout>;
const timers: { open?: Timer; settle?: Timer; close?: Timer; tick?: Timer } = {};

function clear(name: keyof typeof timers) {
  clearTimeout(timers[name]);
  clearInterval(timers[name]);
  timers[name] = undefined;
}

function set(next: Episode) {
  episode = next;
  listeners.forEach((listener) => listener());
}

const text = (value: string): Line => ({ kind: 'text', text: value });
const note = (value: string): Line => ({ kind: 'note', text: value });
const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');

const stillWaking = (request: RequestTrace) =>
  request.code === 'waking' || request.status === 503 || request.status === 504;
const took = (request: RequestTrace) => (request.endedAt ?? 0) - request.startedAt;

/** This wait's requests that have come back. */
function answered(): RequestTrace[] {
  return getTrace().requests.filter(
    (request) => request.startedAt >= start - TICK_MS && request.endedAt !== undefined,
  );
}

function open() {
  clear('open');
  returnToGate();
  const state = getTrace();
  const lines: Line[] = [];
  if (!arrived) {
    arrived = true;
    lines.push(text(NARRATION.arrive));
    const shell = shellMs();
    if (shell !== null) lines.push(note(fill(NARRATION.shell, { shell: formatMs(shell) })));
  }
  lines.push(...describe(getSession().game, factsFrom(state, Date.now())));
  const out = state.requests.find((request) => request.endedAt === undefined);
  lines.push(text(out ? NARRATION.call : NARRATION.porter));
  if (out) lines.push(note(`${out.method} ${out.path}`));
  print(lines);
  set({ phase: 'loading', stay: false });
  timers.tick = setInterval(tick, TICK_MS);
}

/** While the page waits: a line as each stretch of silence passes. */
function tick() {
  const next = NARRATION.stirring[stirred];
  const elapsed = Date.now() - start;
  if (!next || elapsed < next[0] * 1000) return;
  stirred += 1;
  print([text(next[1]), note(fill(NARRATION.stirringNote, { elapsed: formatMs(elapsed) }))]);
}

/** One line for every answer that only said the database was still getting up. */
function retell() {
  const lines: Line[] = [];
  for (const request of answered()) {
    if (!stillWaking(request) || retold.has(request.id)) continue;
    retold.add(request.id);
    lines.push(text(NARRATION.stillWaking), note(summarize(request)));
  }
  print(lines);
}

/** The page is ready, or has failed: say so, with what was measured. */
function finish() {
  clear('tick');
  const back = answered();
  const last = [...back].sort((a, b) => (a.endedAt ?? 0) - (b.endedAt ?? 0)).at(-1);
  // The request that tells the story is the slowest real answer; those that only said
  // "still waking" have had their line already.
  const slowest =
    back
      .filter((request) => !stillWaking(request))
      .sort((a, b) => took(a) - took(b))
      .at(-1) ?? last;
  const failed = last !== undefined && (last.status === 0 || (last.status ?? 0) >= 500);
  const outcome = failed ? NARRATION.gaveUp : slowest ? NARRATION.waited : NARRATION.restored;
  const lines = [
    text(failed ? NARRATION.shut : NARRATION.open),
    note(fill(outcome, { elapsed: formatMs(Date.now() - start) })),
  ];
  if (slowest) lines.push(note(summarize(slowest)));
  if (episode.stay) lines.push(text(NARRATION.stay));
  print(lines);
  set({ phase: 'done', stay: episode.stay, told: slowest });
  if (!episode.stay) timers.close = setTimeout(close, CLOSE_AFTER_MS);
}

function onTrace() {
  const state = getTrace();
  if (state.waiting > 0) {
    clear('settle');
    if (!running) {
      running = true;
      start = state.waitingSince ?? Date.now();
      dismissed = false;
      stirred = 0;
    }
    if (episode.phase === 'idle' && !dismissed && !timers.open) {
      timers.open = setTimeout(open, Math.max(0, OPEN_AFTER_MS - (Date.now() - start)));
    }
  } else if (running && !timers.settle) {
    timers.settle = setTimeout(() => {
      clear('settle');
      clear('open');
      running = false;
      if (episode.phase === 'loading') finish();
    }, SETTLE_MS);
  }
  if (episode.phase === 'loading') retell();
}

/** Start watching the trace; returns the way to stop. The host calls this once. */
export function watchEpisodes(): () => void {
  const stop = subscribeTrace(onTrace);
  onTrace();
  return () => {
    stop();
    (Object.keys(timers) as Array<keyof typeof timers>).forEach(clear);
  };
}

/** Put the gatehouse away. The page under it has been loading all along. */
export function close() {
  clear('close');
  clear('tick');
  if (episode.phase !== 'idle') set(idle);
}

/** Put it away for the rest of this wait. */
export function dismiss() {
  dismissed = true;
  close();
}

/** The player did something: no closing by itself. */
export function touch() {
  clear('close');
  if (episode.phase !== 'idle' && !episode.stay) set({ ...episode, stay: true });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const getEpisode = () => episode;
export const useEpisode = (): Episode => useSyncExternalStore(subscribe, getEpisode, getEpisode);

/** For tests: nothing up, nothing remembered. */
export function resetEpisodes() {
  (Object.keys(timers) as Array<keyof typeof timers>).forEach(clear);
  running = false;
  dismissed = false;
  stirred = 0;
  arrived = false;
  retold.clear();
  set(idle);
}
