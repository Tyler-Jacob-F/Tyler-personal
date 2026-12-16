import { useSyncExternalStore } from 'react';
import { act, type Effect, type Facts, type Game, type Line, startGame } from '@/lib/gatehouse';
import { START } from '@/lib/gatehouse-world';

/**
 * One game for the tab: where the player stands, what they carry and what has been said,
 * shared by the loading overlay and the `/gatehouse` page so a walk begun while a page
 * loaded can be picked up later. Nothing is stored; a reload starts at the gate.
 */
export interface PrintedLine extends Line {
  id: number;
}

export interface Session {
  game: Game;
  lines: PrintedLine[];
}

const KEPT = 200;
const fresh = (): Session => ({ game: startGame(), lines: [] });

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

export function print(lines: Line[], game: Game = session.game) {
  if (lines.length === 0 && game === session.game) return;
  const printed = lines.map((line) => ({ ...line, id: nextId++ }));
  set({ game, lines: [...session.lines, ...printed].slice(-KEPT) });
}

/** A page has begun to wait: the story is told from the gate, whatever room it was left in. */
export function returnToGate() {
  if (session.game.room !== START) set({ ...session, game: { ...session.game, room: START } });
}

/** Echo a command, carry it out, print what it said; the effect is the caller's to perform. */
export function run(input: string, facts: Facts): Effect | undefined {
  const command = input.trim();
  if (!command) return undefined;
  const outcome = act(session.game, command, facts);
  print([{ kind: 'echo', text: command }, ...outcome.lines], outcome.game);
  return outcome.effect;
}
