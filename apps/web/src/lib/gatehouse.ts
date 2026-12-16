import {
  type Direction,
  GATE,
  LANTERN,
  ROOMS,
  type RoomId,
  SAY,
  SLEEPER,
  START,
  type Thing,
} from '@/lib/gatehouse-world';
import { formatMs, type RequestTrace, summarize, type TraceState } from '@/lib/trace';

/**
 * The gatehouse's engine (docs/DESIGN-VALUES.md "The gatehouse"): a parser and seven rooms,
 * pure, with every word in lib/gatehouse-world.ts. `act` takes the game, a line of input
 * and the facts of the moment, and answers with the next game, the lines to print and at
 * most one effect for the screen to carry out. The facts are the live part: the portcullis
 * is down exactly while a page is waiting, and the database in the undercroft is as awake
 * as the last request found it.
 */
export interface Game {
  room: RoomId;
  /** Where the lantern is. */
  lantern: RoomId | 'carried';
}

export type LineKind = 'echo' | 'title' | 'text' | 'note';
export interface Line {
  kind: LineKind;
  text: string;
}

export type Effect = { kind: 'navigate'; to: string } | { kind: 'knock' } | { kind: 'leave' };

export interface Facts {
  /** A page is waiting: the portcullis is down. */
  loading: boolean;
  /** How long it has waited, when it is. */
  elapsedMs: number;
  /** The last request that came back, in one line of fact. */
  lastSummary: string | null;
  /** How long the database took to resume for it, if it had to. */
  lastWakeMs: number | null;
  /** A function reached the database within the cluster's five-minute pause window. */
  awake: boolean;
}

export interface Outcome {
  game: Game;
  lines: Line[];
  effect?: Effect;
}

/** Where the gatehouse can be visited when nothing is loading. */
export const GATEHOUSE_PATH = '/gatehouse';
/** The command field's id, so the overlay can hand it the focus when a key is pressed. */
export const COMMAND_ID = 'gatehouse-command';

export const startGame = (): Game => ({ room: START, lantern: LANTERN.home });

const text = (value: string): Line => ({ kind: 'text', text: value });
const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');

const DIRECTIONS: Record<string, Direction> = {
  n: 'north',
  north: 'north',
  s: 'south',
  south: 'south',
  e: 'east',
  east: 'east',
  w: 'west',
  west: 'west',
  u: 'up',
  up: 'up',
  upstairs: 'up',
  d: 'down',
  down: 'down',
  downstairs: 'down',
};
const ORDER: Direction[] = ['north', 'east', 'south', 'west', 'up', 'down'];

/** Words a player says that carry nothing. "up" is not one: it is a direction. */
const FILLER = new Set(['the', 'a', 'an', 'at', 'to', 'on', 'through', 'into', 'around']);

const VERBS: Record<string, string> = {
  l: 'look',
  look: 'look',
  x: 'examine',
  examine: 'examine',
  read: 'examine',
  inspect: 'examine',
  go: 'go',
  walk: 'go',
  exits: 'exits',
  take: 'take',
  get: 'take',
  grab: 'take',
  drop: 'drop',
  i: 'inventory',
  inv: 'inventory',
  inventory: 'inventory',
  knock: 'knock',
  ring: 'knock',
  call: 'knock',
  wait: 'wait',
  z: 'wait',
  listen: 'listen',
  enter: 'enter',
  open: 'enter',
  spin: 'spin',
  trace: 'trace',
  help: 'help',
  '?': 'help',
  commands: 'help',
  leave: 'leave',
  quit: 'leave',
  exit: 'leave',
  xyzzy: 'magic',
  plugh: 'magic',
};

const lit = (game: Game) => game.room !== 'undercroft' || game.lantern === 'carried';
const lanternHere = (game: Game) => game.lantern === game.room;

function sleeperState(facts: Facts): string {
  if (facts.loading) return SLEEPER.stirring;
  if (facts.awake && facts.lastWakeMs) {
    return fill(SLEEPER.woke, { wake: formatMs(facts.lastWakeMs) });
  }
  return facts.awake ? SLEEPER.awake : SLEEPER.asleep;
}

function exitsOf(game: Game): Direction[] {
  return ORDER.filter((direction) => ROOMS[game.room].exits[direction]);
}

/** The room as it stands: its name, what it looks like now, and what the moment adds. */
export function describe(game: Game, facts: Facts): Line[] {
  const room = ROOMS[game.room];
  const lines: Line[] = [{ kind: 'title', text: room.name }];
  if (!lit(game)) return [...lines, text(SLEEPER.dark)];
  const parts = [room.text];
  if (game.room === 'gatehouse') parts.push(facts.loading ? GATE.down : GATE.up);
  if (game.room === 'undercroft') parts.push(sleeperState(facts));
  if (lanternHere(game)) parts.push(game.room === LANTERN.home ? LANTERN.atHome : LANTERN.dropped);
  lines.push(text(parts.join(' ')));
  if (room.door) lines.push(text(fill(SAY.door, { label: room.door.label })));
  return lines;
}

function find(things: Thing[], noun: string): Thing | undefined {
  return things.find((thing) => thing.names.includes(noun));
}

function examine(game: Game, noun: string, facts: Facts): string {
  if (!noun) return SAY.examineWhat;
  if (LANTERN.names.includes(noun) && (lanternHere(game) || game.lantern === 'carried')) {
    return LANTERN.text;
  }
  if (!lit(game)) return SLEEPER.dark;
  if (game.room === 'gatehouse' && GATE.names.includes(noun)) {
    return facts.loading
      ? fill(GATE.examineDown, { elapsed: formatMs(facts.elapsedMs) })
      : GATE.examineUp;
  }
  if (game.room === 'undercroft' && SLEEPER.names.includes(noun)) {
    return `${SLEEPER.examine} ${sleeperState(facts)}`;
  }
  return find(ROOMS[game.room].things, noun)?.text ?? fill(SAY.noSuchThing, { noun });
}

function go(game: Game, direction: Direction, facts: Facts): Outcome {
  const to = ROOMS[game.room].exits[direction];
  if (game.room === 'gatehouse' && direction === 'south') {
    return { game, lines: [text(SAY.southOfGate)] };
  }
  if (!to) return { game, lines: [text(SAY.noExit)] };
  if (game.room === 'gatehouse' && direction === 'north' && facts.loading) {
    return { game, lines: [text(GATE.blocked)] };
  }
  const next = { ...game, room: to };
  return { game: next, lines: describe(next, facts) };
}

/** One line of input, parsed and carried out. */
export function act(game: Game, input: string, facts: Facts): Outcome {
  const words = input
    .toLowerCase()
    .replace(/[^a-z0-9?\- ]/g, ' ')
    .split(/\s+/)
    .filter((word) => word && !FILLER.has(word));
  // "pick up lantern" is "take lantern"; "look" with a noun is "examine".
  if (words[0] === 'pick' && words[1] === 'up') words.splice(0, 2, 'take');
  const [first = '', ...rest] = words;
  const noun = rest.join(' ');
  const say = (value: string): Outcome => ({ game, lines: [text(value)] });

  if (!first) return { game, lines: [] };
  if (first in DIRECTIONS && rest.length === 0) return go(game, DIRECTIONS[first]!, facts);

  switch (VERBS[first]) {
    case 'look':
      return noun ? say(examine(game, noun, facts)) : { game, lines: describe(game, facts) };
    case 'examine':
      return say(examine(game, noun, facts));
    case 'go': {
      const direction = DIRECTIONS[rest[0] ?? ''];
      return direction ? go(game, direction, facts) : say(SAY.noExit);
    }
    case 'exits': {
      const exits = exitsOf(game);
      return say(exits.length ? fill(SAY.exits, { exits: exits.join(', ') }) : SAY.noExits);
    }
    case 'take':
      if (!noun) return say(SAY.takeWhat);
      if (!LANTERN.names.includes(noun)) {
        const here = lit(game) && find(ROOMS[game.room].things, noun);
        return say(here ? SAY.cannotTake : fill(SAY.noSuchThing, { noun }));
      }
      if (game.lantern === 'carried') return say(LANTERN.have);
      if (!lanternHere(game)) return say(fill(SAY.noSuchThing, { noun }));
      return {
        game: { ...game, lantern: 'carried' },
        lines: [text(game.room === LANTERN.home ? LANTERN.take : LANTERN.takeAgain)],
      };
    case 'drop':
      if (!LANTERN.names.includes(noun) || game.lantern !== 'carried') return say(SAY.notCarrying);
      return { game: { ...game, lantern: game.room }, lines: [text(LANTERN.drop)] };
    case 'inventory':
      return say(game.lantern === 'carried' ? SAY.carrying : SAY.empty);
    case 'knock':
      if (game.room !== 'gatehouse') return say(SAY.knockElsewhere);
      if (facts.loading) return say(SAY.knockWaiting);
      return { game, lines: [text(SAY.knock)], effect: { kind: 'knock' } };
    case 'wait':
      return say(
        facts.loading ? fill(SAY.waitLoading, { elapsed: formatMs(facts.elapsedMs) }) : SAY.wait,
      );
    case 'listen':
      if (game.room === 'undercroft') return say(SAY.listenUndercroft);
      return say(facts.loading ? SAY.listenLoading : SAY.listen);
    case 'enter': {
      const door = ROOMS[game.room].door;
      if (!door || !lit(game)) return say(SAY.noDoor);
      return {
        game,
        lines: [text(fill(SAY.enter, { label: door.label }))],
        effect: { kind: 'navigate', to: door.to },
      };
    }
    case 'spin':
      return say(game.room === 'hall' ? SAY.spin : SAY.noWheel);
    case 'trace':
      return facts.lastSummary
        ? { game, lines: [{ kind: 'note', text: facts.lastSummary }] }
        : say(SAY.noTrace);
    case 'help':
      return say(SAY.help);
    case 'leave':
      return { game, lines: [text(SAY.leave)], effect: { kind: 'leave' } };
    case 'magic':
      return say(SAY.magic);
    default:
      return say(SAY.huh);
  }
}

/** The commands worth a tap right now, for a phone with no wish to type. */
export function suggestions(game: Game, facts: Facts): string[] {
  const out = ['look'];
  if (facts.loading) out.push('wait', 'listen');
  if (game.room === 'gatehouse') {
    out.push('knock', 'read notice');
    if (lanternHere(game)) out.push('take lantern');
  }
  if (lit(game)) {
    if (ROOMS[game.room].door) out.push('enter');
    if (game.room === 'hall') out.push('spin wheel');
    if (game.room === 'undercroft') out.push('examine database');
  }
  out.push(...exitsOf(game));
  if (facts.lastSummary) out.push('trace');
  out.push('help');
  return out;
}

/** The cluster pauses after five minutes of quiet (infra/lib/data-stack.ts). */
const PAUSE_AFTER_MS = 5 * 60_000;

/** The last request to come back, if any has. */
export function lastAnswered(trace: TraceState): RequestTrace | undefined {
  return [...trace.requests].reverse().find((request) => request.endedAt !== undefined);
}

/** The facts of the moment, read from what the browser recorded. */
export function factsFrom(trace: TraceState, now: number): Facts {
  const last = lastAnswered(trace);
  const reached = [...trace.requests]
    .reverse()
    .find((request) => request.endedAt !== undefined && request.server?.db);
  return {
    loading: trace.waiting > 0,
    elapsedMs: trace.waitingSince === null ? 0 : Math.max(0, now - trace.waitingSince),
    lastSummary: last ? summarize(last) : null,
    lastWakeMs: reached?.server?.wake ?? null,
    awake: Boolean(reached?.endedAt && now - reached.endedAt < PAUSE_AFTER_MS),
  };
}
