import { useSyncExternalStore } from 'react';
import { act, type Effect, type Facts, type Game, type Line, startGame } from '@/lib/gatehouse';

/**
 * One game for the tab: where the player stands, what they carry and what has been said,
 * shared by the loading overlay and the `/gatehouse` page so a walk begun while a page
 * loaded can be picked up later. A reload starts at the gate again, but what was solved
 * stays solved: the flags are kept in the browser.
 */
export interface PrintedLine extends Line {
  id: number;
}

export interface Session {
  game: Game;
  lines: PrintedLine[];
  /** The player has gone past the title screen. */
  greeted: boolean;
}

const KEPT = 200;
/** What stays done between visits: the flags, and nothing else. */
export const FLAGS_KEY = 'keep.gatehouse';

function remembered(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(FLAGS_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((flag) => typeof flag === 'string') : [];
  } catch {
    return [];
  }
}

function remember(flags: string[]) {
  try {
    window.localStorage.setItem(FLAGS_KEY, JSON.stringify(flags));
  } catch {
    // The gate stays open for the tab; the next visit solves it again.
  }
}

const fresh = (): Session => ({ game: startGame(remembered()), lines: [], greeted: false });

let session = fresh();
let nextId = 1;
const listeners = new Set<() => void>();

function set(next: Session) {
  session = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const getSession = () => session;
export const useSession = (): Session => useSyncExternalStore(subscribe, getSession, getSession);

/** For tests: back to the gate with nothing said. */
export function resetSession() {
  nextId = 1;
  set(fresh());
}

export function print(lines: Line[], game: Game = session.game, clear = false) {
  if (lines.length === 0 && game === session.game && !clear) return;
  const printed = lines.map((line) => ({ ...line, id: nextId++ }));
  if (game.flags !== session.game.flags) remember(game.flags);
  set({ ...session, game, lines: [...(clear ? [] : session.lines), ...printed].slice(-KEPT) });
}

/** Past the title screen and into the room; or back to the title, when a new wait begins. */
export function greet(greeted = true) {
  if (session.greeted !== greeted) set({ ...session, greeted });
}

/**
 * Carry a command out and print what it said; the effect is the caller's to perform. A
 * command that walks into a room wipes the screen first, and is not echoed onto the new one.
 */
export function run(input: string, facts: Facts): Effect | undefined {
  const command = input.trim();
  if (!command) return undefined;
  const outcome = act(session.game, command, facts);
  const lines = outcome.clear
    ? outcome.lines
    : [{ kind: 'input' as const, text: command }, ...outcome.lines];
  print(lines, outcome.game, outcome.clear);
  return outcome.effect;
}
