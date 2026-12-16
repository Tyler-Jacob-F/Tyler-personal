import {
  type Direction,
  LANTERN,
  ROOMS,
  type RoomId,
  SAY,
  SLEEPER,
  START,
  type Thing,
  TRIGGERS,
} from '@/lib/gatehouse-world';
import { formatMs, type RequestTrace, stations, summarize, type TraceState } from '@/lib/trace';

/**
 * The gatehouse's engine (docs/DESIGN-VALUES.md "The gatehouse"): a parser and seven rooms,
 * pure, with every word and every puzzle in lib/gatehouse-world.ts. `act` takes the game,
 * a line of input and the facts of the moment, and answers with the next game, the lines
 * to print and at most one effect for the screen to carry out. Walking into a room clears
 * the screen, as a MUD does. The facts are the live part: the database in the undercroft
 * is as awake as the last request found it.
 */
export interface Game {
  room: RoomId;
  /** Where the lantern is. */
  lantern: RoomId | 'carried';
  /** What has been done that stays done: a gate opened, a puzzle solved. */
  flags: string[];
}

/**
 * input  what the player typed
 * title  a room's name
 * text   what the room or the game says
 * exits  the line of ways out
 * event  something heard from elsewhere: the house waking
 * note   a measured figure
 */
export type LineKind = 'input' | 'title' | 'text' | 'exits' | 'event' | 'note';
export interface Line {
  kind: LineKind;
  text: string;
}

export type Effect = { kind: 'navigate'; to: string } | { kind: 'knock' } | { kind: 'leave' };

export interface Facts {
  /** A page is waiting on the house. */
  loading: boolean;
  /** How long it has waited, when it is. */
  elapsedMs: number;
  /** The request worth telling about, line by line: what it was, then each station it passed. */
  lastTrace: string[] | null;
  /** How long the database took to resume for it, if it had to. */
  lastWakeMs: number | null;
  /** A function reached the database within the cluster's five-minute pause window. */
  awake: boolean;
}

export interface Outcome {
  game: Game;
  lines: Line[];
  effect?: Effect;
  /** Wipe the screen before printing: the player walked into a room, or asked. */
  clear?: boolean;
}

/** Where the gatehouse can be visited when nothing is loading. */
export const GATEHOUSE_PATH = '/gatehouse';
/** The command field's id, so the overlay can hand it the focus when a key is pressed. */
export const COMMAND_ID = 'gatehouse-command';

export const startGame = (flags: string[] = []): Game => ({
  room: START,
  lantern: LANTERN.home,
  flags,
});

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
  say: 'say',
  "'": 'say',
  push: 'push',
  pull: 'push',
  who: 'who',
  clear: 'clear',
  cls: 'clear',
  score: 'trace',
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

const shut = (game: Game, direction: Direction) => {
  const closed = ROOMS[game.room].closed?.[direction];
  return closed && !game.flags.includes(closed.flag) ? closed : undefined;
};

/** The ways out of the room, in a fixed order. */
function exitsOf(game: Game): Direction[] {
  return ORDER.filter((direction) => ROOMS[game.room].exits[direction]);
}

function exitsLine(game: Game): string {
  const exits = exitsOf(game).map((direction) =>
    shut(game, direction) ? fill(SAY.closed, { direction }) : direction,
  );
  return exits.length ? fill(SAY.exits, { exits: exits.join(' ') }) : SAY.noExits;
}

/** The room as a MUD prints it: name, description, exits, then what is lying about. */
export function describe(game: Game, facts: Facts): Line[] {
  const room = ROOMS[game.room];
  const lines: Line[] = [{ kind: 'title', text: room.name }];
  if (!lit(game)) return [...lines, text(SLEEPER.dark), { kind: 'exits', text: exitsLine(game) }];
  lines.push(text(game.room === 'undercroft' ? `${room.text} ${sleeperState(facts)}` : room.text));
  lines.push({ kind: 'exits', text: exitsLine(game) });
  if (lanternHere(game)) {
    lines.push(text(game.room === LANTERN.home ? LANTERN.atHome : LANTERN.dropped));
  }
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
  if (game.room === 'undercroft' && SLEEPER.names.includes(noun)) {
    return `${SLEEPER.examine} ${sleeperState(facts)}`;
  }
  const thing = find(ROOMS[game.room].things, noun);
  if (!thing) return fill(SAY.noSuchThing, { noun });
  if (!thing.state) return thing.text;
  const { flag, set, unset } = thing.state;
  return `${thing.text} ${game.flags.includes(flag) ? set : unset}`;
}

function go(game: Game, direction: Direction, facts: Facts): Outcome {
  const to = ROOMS[game.room].exits[direction];
  if (game.room === 'gatehouse' && direction === 'south') {
    return { game, lines: [text(SAY.southOfGate)] };
  }
  if (!to) return { game, lines: [text(SAY.noExit)] };
  const closed = shut(game, direction);
  if (closed) return { game, lines: [text(closed.text)] };
  const next = { ...game, room: to };
  return { game: next, lines: describe(next, facts), clear: true };
}

/** Say something aloud. In the right room, the right word does something. */
function speak(game: Game, words: string): Outcome {
  if (!words) return { game, lines: [text(SAY.sayWhat)] };
  const lines = [text(fill(SAY.say, { words: /[.!?]$/.test(words) ? words : `${words}.` }))];
  const spoken = words
    .toLowerCase()
    .replace(/[^a-z ]/g, '')
    .trim();
  const trigger = TRIGGERS.find((t) => t.room === game.room && t.say === spoken);
  if (!trigger) return { game, lines };
  if (game.flags.includes(trigger.flag)) return { game, lines: [...lines, text(trigger.again)] };
  return {
    game: { ...game, flags: [...game.flags, trigger.flag] },
    lines: [...lines, text(trigger.text)],
  };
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
  // What is said is kept as it was typed: capitals, punctuation and all.
  if (VERBS[first] === 'say' || input.trim().startsWith("'")) {
    return speak(
      game,
      input
        .trim()
        .replace(/^('|\S+)\s*/, '')
        .replace(/^["“]|["”]$/g, ''),
    );
  }
  if (first in DIRECTIONS && rest.length === 0) return go(game, DIRECTIONS[first]!, facts);

  switch (VERBS[first]) {
    case 'look':
      return noun
        ? say(examine(game, noun, facts))
        : { game, lines: describe(game, facts), clear: true };
    case 'clear':
      return { game, lines: describe(game, facts), clear: true };
    case 'who':
      return say(SAY.who);
    case 'push':
      return say(find(ROOMS[game.room].things, noun)?.state ? SAY.pushGate : SAY.cannotTake);
    case 'examine':
      return say(examine(game, noun, facts));
    case 'go': {
      const direction = DIRECTIONS[rest[0] ?? ''];
      return direction ? go(game, direction, facts) : say(SAY.noExit);
    }
    case 'exits':
      return { game, lines: [{ kind: 'exits', text: exitsLine(game) }] };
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
      return facts.lastTrace
        ? { game, lines: facts.lastTrace.map((line) => ({ kind: 'note', text: line })) }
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

/** The commands worth a tap right now, for a phone with no wish to type. Never an answer. */
export function suggestions(game: Game, facts: Facts): string[] {
  const out = ['look'];
  if (game.room === 'gatehouse') {
    out.push('examine gate', 'read notice', 'knock');
    if (lanternHere(game)) out.push('take lantern');
  }
  if (facts.loading) out.push('wait', 'listen');
  if (lit(game)) {
    if (ROOMS[game.room].door) out.push('enter');
    if (game.room === 'hall') out.push('spin wheel');
    if (game.room === 'undercroft') out.push('examine database');
  }
  out.push(...exitsOf(game).filter((direction) => !shut(game, direction)));
  if (facts.lastTrace) out.push('trace');
  out.push('help');
  return out;
}

/** The cluster pauses after five minutes of quiet (infra/lib/data-stack.ts). */
const PAUSE_AFTER_MS = 5 * 60_000;

const answered = (request: RequestTrace) => request.endedAt !== undefined;
const took = (request: RequestTrace) => (request.endedAt ?? 0) - request.startedAt;

/**
 * The request worth telling about: the slowest of the last minute's answers, since that is
 * the one a wait was for; failing that, the last to come back.
 */
export function worthTelling(trace: TraceState, now: number): RequestTrace | undefined {
  const back = trace.requests.filter(answered);
  const recent = back.filter((request) => now - (request.endedAt ?? 0) < 60_000);
  return [...recent].sort((a, b) => took(a) - took(b)).at(-1) ?? back.at(-1);
}

/** A request as `trace` prints it: what it was, then each station with its figure. */
export function traceLines(request: RequestTrace): string[] {
  return [
    summarize(request).split(' · ').slice(0, 2).join(' · '),
    ...stations(request, request.endedAt ?? request.startedAt).map(
      (station) => `  ${station.room} (${station.name}): ${station.figure || 'not reached'}`,
    ),
  ];
}

/** The facts of the moment, read from what the browser recorded. */
export function factsFrom(trace: TraceState, now: number): Facts {
  const told = worthTelling(trace, now);
  const reached = [...trace.requests]
    .reverse()
    .find((request) => answered(request) && request.server?.db);
  return {
    loading: trace.waiting > 0,
    elapsedMs: trace.waitingSince === null ? 0 : Math.max(0, now - trace.waitingSince),
    lastTrace: told ? traceLines(told) : null,
    lastWakeMs: reached?.server?.wake ?? null,
    awake: Boolean(reached?.endedAt && now - reached.endedAt < PAUSE_AFTER_MS),
  };
}
