import { useSyncExternalStore } from 'react';
import { describe, factsFrom, type Line } from '@/lib/gatehouse';
import { getSession, greet, print } from '@/lib/gatehouse-session';
import { NARRATION } from '@/lib/gatehouse-world';
import { formatMs, getTrace, type RequestTrace, subscribeTrace } from '@/lib/trace';

/**
 * When the loading screen opens and closes, and what it says while it is up
 * (docs/DESIGN-VALUES.md "The gatehouse"). An episode is one wait: from the first `Loading`
 * on screen to the last one gone. This module watches lib/trace.ts and keeps the clock;
 * components/GatehouseHost.tsx only draws what it reports.
 *
 *   idle     nothing is up
 *   loading  the page is waiting, and the house is heard waking
 *   done     the page is ready; an untouched gatehouse closes itself after a beat
 */
export type Phase = 'idle' | 'loading' | 'done';

export interface Episode {
  phase: Phase;
  /** The player did something, so the gatehouse stays up until they leave. */
  stay: boolean;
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
const event = (value: string): Line => ({ kind: 'event', text: value });
const note = (value: string): Line => ({ kind: 'note', text: value });
const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');

const stillWaking = (request: RequestTrace) =>
  request.code === 'waking' || request.status === 503 || request.status === 504;

/** This wait's requests that have come back. */
function answered(): RequestTrace[] {
  return getTrace().requests.filter(
    (request) => request.startedAt >= start - TICK_MS && request.endedAt !== undefined,
  );
}

/**
 * The gatehouse comes up on its title screen, with the player where they last stood behind
 * it. The room is printed if nothing is on screen yet, then the first word that the house
 * is asleep.
 */
function open() {
  clear('open');
  // Every wait begins on the title screen, which says plainly that a page is loading.
  greet(false);
  const state = getTrace();
  const session = getSession();
  const lines: Line[] =
    session.lines.length === 0 ? describe(session.game, factsFrom(state, Date.now())) : [];
  const out = state.requests.some((request) => request.endedAt === undefined);
  lines.push(event(out ? NARRATION.asleep : NARRATION.porter));
  print(lines);
  set({ phase: 'loading', stay: false });
  timers.tick = setInterval(tick, TICK_MS);
}

/** While the page waits: a line as each stretch of silence passes. */
function tick() {
  const next = NARRATION.stirring[stirred];
  if (!next || Date.now() - start < next[0] * 1000) return;
  stirred += 1;
  print([event(next[1])]);
}

/** One line for every answer that only said the database was still getting up. */
function retell() {
  const lines: Line[] = [];
  for (const request of answered()) {
    if (!stillWaking(request) || retold.has(request.id)) continue;
    retold.add(request.id);
    lines.push(event(NARRATION.stillWaking));
  }
  print(lines);
}

/** The page is ready, or has failed: one line, and how long it took. */
function finish() {
  clear('tick');
  const back = answered();
  const last = [...back].sort((a, b) => (a.endedAt ?? 0) - (b.endedAt ?? 0)).at(-1);
  const failed = last !== undefined && (last.status === 0 || (last.status ?? 0) >= 500);
  const outcome = failed ? NARRATION.gaveUp : last ? NARRATION.waited : NARRATION.restored;
  const lines = [
    event(failed ? NARRATION.failed : NARRATION.awake),
    note(fill(outcome, { elapsed: formatMs(Date.now() - start) })),
  ];
  if (episode.stay) lines.push(text(NARRATION.stay));
  print(lines);
  set({ phase: 'done', stay: episode.stay });
  if (!episode.stay) timers.close = setTimeout(close, CLOSE_AFTER_MS);
}

function onTrace() {
  if (!enabled) return;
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

let enabled = true;
/**
 * The test setup turns the gatehouse off, so a slow runner cannot open it over a screen
 * some other test is reading; its own tests turn it back on.
 */
export function enableEpisodes(on: boolean) {
  enabled = on;
}

/** Start watching the trace; returns the way to stop. The host calls this once. */
export function watchEpisodes(): () => void {
  const stop = subscribeTrace(onTrace);
  onTrace();
  return () => {
    stop();
    resetEpisodes();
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

/** Nothing up, nothing remembered: the host has gone, or a test is starting. */
export function resetEpisodes() {
  (Object.keys(timers) as Array<keyof typeof timers>).forEach(clear);
  running = false;
  dismissed = false;
  stirred = 0;
  retold.clear();
  if (episode !== idle) set(idle);
}
