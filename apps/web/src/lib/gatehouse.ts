import {
  type Direction,
  type Item,
  ITEMS,
  ROOMS,
  type RoomId,
  SAY,
  START,
  type Thing,
  type Trigger,
  TRIGGERS,
  UNBUILT,
} from '@/lib/gatehouse-world';
import { formatMs, type RequestTrace, stations, summarize, type TraceState } from '@/lib/trace';

/**
 * The gatehouse's engine (docs/DESIGN-VALUES.md "The gatehouse"): a parser and a map of
 * rooms, pure, with every word and every puzzle in lib/gatehouse-world.ts. `act` takes the
 * game, a line of input and the facts of the moment, and answers with the next game, the
 * lines to print and at most one effect for the screen to carry out. Walking into a room
 * clears the screen, as a MUD does. An exit whose room is not written yet says so.
 */
export interface Game {
  room: RoomId;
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

export type Effect = { kind: 'leave' };

export interface Facts {
  /** A page is waiting on the house. */
  loading: boolean;
  /** How long it has waited, when it is. */
  elapsedMs: number;
  /** The request worth telling about, line by line: what it was, then each station it passed. */
  lastTrace: string[] | null;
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

export const startGame = (flags: string[] = []): Game => ({ room: START, flags });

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
  enter: 'enter',
  in: 'enter',
  inside: 'enter',
  say: 'say',
  "'": 'say',
  push: 'push',
  pull: 'push',
  touch: 'push',
  feel: 'push',
  open: 'push',
  who: 'who',
  clear: 'clear',
  cls: 'clear',
  exits: 'exits',
  take: 'take',
  get: 'take',
  grab: 'take',
  pick: 'take',
  pluck: 'take',
  eat: 'eat',
  bite: 'eat',
  taste: 'eat',
  i: 'inventory',
  inv: 'inventory',
  inventory: 'inventory',
  wait: 'wait',
  z: 'wait',
  listen: 'listen',
  trace: 'trace',
  score: 'trace',
  help: 'help',
  '?': 'help',
  commands: 'help',
  leave: 'leave',
  quit: 'leave',
  exit: 'leave',
  xyzzy: 'magic',
  plugh: 'magic',
};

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

/** The room as a MUD prints it: name, description, exits. */
export function describe(game: Game): Line[] {
  const room = ROOMS[game.room];
  return [
    { kind: 'title', text: room.name },
    text(room.text),
    { kind: 'exits', text: exitsLine(game) },
  ];
}

function find(things: Thing[], noun: string): Thing | undefined {
  return things.find((thing) => thing.names.includes(noun));
}

/** What is carried: every item whose flag is set and whose end has not come. */
function carried(game: Game): Item[] {
  return ITEMS.filter(
    (item) => game.flags.includes(item.from) && !(item.until && game.flags.includes(item.until)),
  );
}

/** Look at something, and remember having looked where the world asks for that. */
function inspect(game: Game, noun: string): Outcome {
  const seen = find(ROOMS[game.room].things, noun)?.seen;
  const next =
    seen && !game.flags.includes(seen) ? { ...game, flags: [...game.flags, seen] } : game;
  return { game: next, lines: [text(examine(game, noun))] };
}

/** Something in the hand is looked at before something in the room. */
function examine(game: Game, noun: string): string {
  if (!noun) return SAY.examineWhat;
  const held = carried(game).find((item) => item.names.includes(noun));
  if (held) return held.text;
  const thing = find(ROOMS[game.room].things, noun);
  if (!thing) return fill(SAY.noSuchThing, { noun });
  if (!thing.state) return thing.text;
  const { flag, set, unset } = thing.state;
  return game.flags.includes(flag) ? set : `${thing.text} ${unset}`;
}

const triggerFor = (game: Game, verb: Trigger['verb'], words: string) =>
  TRIGGERS.find((t) => t.room === game.room && t.verb === verb && t.words.includes(words));

/** A puzzle step: done already, not yet possible, or done now. */
function pull(game: Game, trigger: Trigger, before: Line[] = []): Outcome {
  const say = (value: string): Outcome => ({ game, lines: [...before, text(value)] });
  if (game.flags.includes(trigger.flag)) return say(trigger.again);
  if (trigger.needs && !game.flags.includes(trigger.needs.flag)) return say(trigger.needs.text);
  return {
    game: { ...game, flags: [...game.flags, trigger.flag] },
    lines: [...before, text(trigger.text)],
  };
}

/**
 * Walk. A shut exit says why. An exit whose room is not written yet says the place is
 * still being built, and so does any other way on once the room's shut exits are open:
 * past the gate, everything is scaffolding for now.
 */
function go(game: Game, direction: Direction): Outcome {
  const say = (value: string): Outcome => ({ game, lines: [text(value)] });
  const room = ROOMS[game.room];
  const closed = shut(game, direction);
  if (closed) return say(closed.text);
  if (game.room === START && direction === 'south') return say(SAY.southOfGate);
  const to = room.exits[direction];
  if (to && to !== UNBUILT) {
    const next = { ...game, room: to };
    return { game: next, lines: describe(next), clear: true };
  }
  const opened = Object.values(room.closed ?? {}).every(({ flag }) => game.flags.includes(flag));
  return say(to === UNBUILT || opened ? SAY.construction : SAY.noExit);
}

/** Say something aloud. In the right room, the right word does something. */
function speak(game: Game, words: string): Outcome {
  if (!words) return { game, lines: [text(SAY.sayWhat)] };
  const lines = [text(fill(SAY.say, { words: /[.!?]$/.test(words) ? words : `${words}.` }))];
  const spoken = words
    .toLowerCase()
    .replace(/[^a-z ]/g, '')
    .trim();
  const trigger = triggerFor(game, 'say', spoken);
  return trigger ? pull(game, trigger, lines) : { game, lines };
}

/** One line of input, parsed and carried out. */
export function act(game: Game, input: string, facts: Facts): Outcome {
  const words = input
    .toLowerCase()
    .replace(/[^a-z0-9?\- ]/g, ' ')
    .split(/\s+/)
    .filter((word) => word && !FILLER.has(word));
  const [first = '', ...rest] = words;
  const noun = rest.join(' ');
  const say = (value: string): Outcome => ({ game, lines: [text(value)] });

  if (!first && !input.trim().startsWith("'")) return { game, lines: [] };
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
  if (first in DIRECTIONS && rest.length === 0) return go(game, DIRECTIONS[first]!);

  switch (VERBS[first]) {
    case 'look':
      return noun ? inspect(game, noun) : { game, lines: describe(game), clear: true };
    case 'clear':
      return { game, lines: describe(game), clear: true };
    case 'examine':
      return inspect(game, noun);
    case 'go': {
      if (rest[0] === 'in' || rest[0] === 'inside') return enter(game);
      const direction = DIRECTIONS[rest[0] ?? ''];
      return direction ? go(game, direction) : say(SAY.noExit);
    }
    case 'enter':
      return enter(game);
    case 'exits':
      return { game, lines: [{ kind: 'exits', text: exitsLine(game) }] };
    case 'who':
      return say(SAY.who);
    case 'push':
      return say(pushed(game, noun));
    case 'take': {
      // "pick up the peach"
      const what = noun.replace(/^up /, '');
      if (!what) return say(SAY.takeWhat);
      const trigger = triggerFor(game, 'take', what);
      if (trigger) return pull(game, trigger);
      return say(
        find(ROOMS[game.room].things, what)
          ? SAY.cannotTake
          : fill(SAY.noSuchThing, { noun: what }),
      );
    }
    case 'eat': {
      if (!noun) return say(SAY.eatWhat);
      const trigger = triggerFor(game, 'eat', noun);
      if (trigger) return pull(game, trigger);
      return say(
        find(ROOMS[game.room].things, noun) ? SAY.cannotEat : fill(SAY.noSuchThing, { noun }),
      );
    }
    case 'inventory': {
      const items = carried(game).map((item) => item.name);
      return say(items.length ? fill(SAY.carrying, { items: items.join(', ') }) : SAY.empty);
    }
    case 'wait':
      return say(
        facts.loading ? fill(SAY.waitLoading, { elapsed: formatMs(facts.elapsedMs) }) : SAY.wait,
      );
    case 'listen':
      return say(facts.loading ? SAY.listenLoading : SAY.listen);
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

/** A hand on something: the gate answers for itself, shut or open. */
function pushed(game: Game, noun: string): string {
  const state = find(ROOMS[game.room].things, noun)?.state;
  if (!state) return SAY.cannotTake;
  return game.flags.includes(state.flag) ? state.set : SAY.pushGate;
}

/** "enter", "in": the way the room leads on, if it has one. */
function enter(game: Game): Outcome {
  const inward = ROOMS[game.room].inward;
  return inward ? go(game, inward) : { game, lines: [text(SAY.noExit)] };
}

/** The commands worth a tap right now, for a phone with no wish to type. */
export function suggestions(game: Game, facts: Facts): string[] {
  const out = ['look', ...primary(game), ...steps(game)];
  if (facts.loading) out.push('wait', 'listen');
  out.push(...exitsOf(game).filter((direction) => !shut(game, direction)));
  if (facts.lastTrace) out.push('trace');
  out.push('help');
  return out;
}

/** The next step of a puzzle, once the player has seen what it is done to. */
function steps(game: Game): string[] {
  const has = (flag: string) => game.flags.includes(flag);
  return TRIGGERS.filter(
    (t) => t.room === game.room && t.hint && has(t.hint) && !has(t.flag) && t.verb !== 'say',
  ).map((t) => `${t.verb} ${t.words[0]}`);
}

/** "examine" and the first name of each thing in the room: the extras worth a look. */
function primary(game: Game): string[] {
  return ROOMS[game.room].things.slice(0, 2).map((thing) => `examine ${thing.names[0]}`);
}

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
  return {
    loading: trace.waiting > 0,
    elapsedMs: trace.waitingSince === null ? 0 : Math.max(0, now - trace.waitingSince),
    lastTrace: told ? traceLines(told) : null,
  };
}
