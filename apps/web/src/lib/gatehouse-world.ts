/**
 * Every word the gatehouse says (docs/DESIGN-VALUES.md "The gatehouse"): the title screen,
 * the room, what is in it, the puzzle, the answers to commands, and the lines heard while
 * the house wakes. The engine in lib/gatehouse.ts holds no prose. This file is Tyler's to
 * rewrite. `{braces}` are filled in by the engine.
 *
 * The game is one room so far. More are added here: a room in ROOMS, an exit that names it
 * in place of UNBUILT, and a trigger if it has a puzzle.
 */
export type RoomId = 'gatehouse';

export type Direction = 'north' | 'south' | 'east' | 'west' | 'up' | 'down';

/** Where an exit leads when the room behind it has not been written yet. */
export const UNBUILT = 'unbuilt';

/** An "extra": something in a room that can be looked at. */
export interface Thing {
  /** Every noun that means this thing. */
  names: string[];
  text: string;
  /** A sentence added to the text by whether a flag is set: a gate open or shut. */
  state?: { flag: string; set: string; unset: string };
}

/** An exit that stays shut until a flag is set. */
export interface Closed {
  flag: string;
  /** What trying it says while it is shut. */
  text: string;
}

export interface Room {
  name: string;
  text: string;
  exits: Partial<Record<Direction, RoomId | typeof UNBUILT>>;
  /** Exits that begin shut. */
  closed?: Partial<Record<Direction, Closed>>;
  /** Which way "enter" and "in" go. */
  inward?: Direction;
  things: Thing[];
}

/**
 * A puzzle: say the word in the room and the flag is set. Flags are remembered by the
 * browser, so a gate opened once stays open. Add an easter egg by adding a trigger here
 * and something for its flag to change (a closed exit, a thing's state).
 */
export interface Trigger {
  room: RoomId;
  /** The word to say, lower case. Punctuation and capitals in what is said do not matter. */
  say: string;
  flag: string;
  text: string;
  /** What saying it again does. */
  again: string;
}

export const GATE_OPEN = 'gate-open';

export const TRIGGERS: Trigger[] = [
  {
    room: 'gatehouse',
    say: 'mellon',
    flag: GATE_OPEN,
    text: 'For a moment nothing. Then the star in the middle of the gate takes the light, a line runs down the stone from top to bottom, and the two leaves swing inward without a sound. The way north is open.',
    again: 'The gate is already open. It heard you the first time.',
  },
];

/**
 * The title screen, as a MUD greets a connection: the tower, what is happening, and the
 * invitation. The tower is drawn in block and shade characters, ANSI-art fashion. Two
 * letters stand in for the parts that take the accent: `F` is the pennant, and `#` the
 * window, which is dark while the house sleeps and lit once it is awake. Every row may be
 * a different length; keep them under 30 columns so the tower fits a phone.
 */
export const TITLE = {
  art: [
    '             ▐FF',
    '             ▐',
    '       █ █ █ █ █ █ █',
    '       ▓▓▓▓▓▓▓▓▓▓▓▓▓',
    '       ▓▓▓▓▓▓▓▓▓▓▓▓▓',
    '       ▓▓▓▓▓███▓▓▓▓▓',
    '       ▓▓▓▓▓█#█▓▓▓▓▓',
    '       ▓▓▓▓▓███▓▓▓▓▓',
    ' █ █ █ ▓▓▓▓▓▓▓▓▓▓▓▓▓ █ █ █',
    ' ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓',
    ' ▓▓▓▓▓▓▓▓▓▓▓███▓▓▓▓▓▓▓▓▓▓▓',
    ' ▓▓▓▓▓▓▓▓▓▓█   █▓▓▓▓▓▓▓▓▓▓',
    ' ▓▓▓▓▓▓▓▓▓▓█   █▓▓▓▓▓▓▓▓▓▓',
    '░░░░░░░░░░░░░░░░░░░░░░░░░░░',
  ],
  artLabel: 'A keep: a tall tower between two lower ones, a pennant at the top.',
  name: 'The Keep',
  loading: 'Loading your page',
  ready: 'Your page is ready',
  why: 'The database sleeps when nobody is here, and it is getting up. That usually takes about fifteen seconds.',
  welcome: 'In the meantime, this is a small MUD. You are welcome to play.',
  visiting: 'A small MUD at the gate of the site. You are welcome to play.',
  start: 'Enter the gatehouse',
  hint: 'or press Enter',
};

export const START: RoomId = 'gatehouse';

export const ROOMS: Record<RoomId, Room> = {
  gatehouse: {
    name: 'The Gatehouse',
    text: 'A square stone room under the gate tower, at the end of the only road. The north wall is a gate of grey stone with something cut into it. A notice is nailed up beside it.',
    exits: { north: UNBUILT },
    closed: {
      north: { flag: GATE_OPEN, text: 'The gate is shut, and has no handle, latch or keyhole.' },
    },
    inward: 'north',
    things: [
      {
        names: ['gate', 'door', 'doors', 'engraving', 'inscription', 'wall', 'arch', 'star'],
        text: 'Two tall leaves of grey stone that meet without a seam. An arch of interlaced letters is cut over them, with two trees climbing the pillars on either side, a crown above, and one star with many rays in the middle. The engraving under the arch reads: SPEAK, FRIEND, AND ENTER.',
        state: {
          flag: GATE_OPEN,
          set: 'The leaves stand open.',
          unset: 'There is no handle, and pushing does nothing.',
        },
      },
      {
        names: ['notice', 'sign', 'paper'],
        text: 'THE KEEP. A personal system of record: recipes, a commonplace book, a small group’s week. Nothing here is always on except a database, and it sleeps.',
      },
      {
        names: ['road'],
        text: 'One road, and you are at the end of it.',
      },
    ],
  },
};

/** What commands answer. */
export const SAY = {
  help: 'look · examine <thing> · say <words> · north south east west up down · exits · inventory · wait · listen · who · trace · clear · leave',
  huh: 'Huh? Type “help” for what works here.',
  noSuchThing: 'You see no {noun} here.',
  examineWhat: 'Examine what?',
  takeWhat: 'Take what?',
  cannotTake: 'That stays where it is.',
  noExit: 'You cannot go that way.',
  southOfGate: 'The road goes back the way you came. You have only just arrived.',
  /** Any way on that has not been written yet: through the open gate, or anywhere past it. */
  construction:
    'Beyond here the Keep is still under construction: there is scaffolding where the rooms should be. More are forthcoming. Come back and try the gate again.',
  exits: '[Exits: {exits}]',
  noExits: '[Exits: none]',
  closed: '{direction} (closed)',
  say: 'You say, “{words}”',
  sayWhat: 'Say what?',
  who: 'You are the only one here.',
  empty: 'You are carrying nothing.',
  wait: 'Time passes.',
  waitLoading: 'Time passes: {elapsed} of it, so far, while the house wakes.',
  listen: 'Wind in the gate tower. Nothing else.',
  listenLoading: 'Somewhere below, something heavy shifts and settles.',
  noTrace: 'Nothing has gone out to the house yet.',
  pushGate: 'It does not move. It is not that kind of gate.',
  leave: 'You step back out of the story.',
  magic: 'Nothing happens.',
};

/**
 * The house waking, heard in the room one line at a time, the way a MUD echoes weather to
 * a zone. The figures live in the prompt and behind `trace`.
 */
export const NARRATION = {
  asleep: 'The house is dark. Someone has gone down to wake it.',
  porter: 'The porter is looking for your name in the book.',
  /** Seconds of waiting, and the line that is heard once that many have passed. */
  stirring: [
    [3, 'Somewhere under the hall, something large turns over in its sleep.'],
    [8, 'A chain shifts in the dark. Whatever it is, it is getting up.'],
    [15, 'Footsteps on a stair, unhurried.'],
    [24, 'A light moves in a high window.'],
    [35, 'It has been a long sleep. Still coming.'],
  ] as Array<[number, string]>,
  stillWaking: 'A voice from below: “Still getting up.”',
  awake: 'A bell rings in the gate tower. The house is awake.',
  failed: 'No bell. The house has not answered; the page will say why.',
  stay: 'Your page is ready. Type “leave” to go in, or stay.',
  restored: 'your session was restored in {elapsed}',
  waited: 'the page was ready after {elapsed}; type “trace” for where the time went',
  gaveUp: 'gave up after {elapsed}; type “trace” for where the time went',
  /** The prompt while the page waits, and when it is ready. */
  promptWaiting: '{elapsed} · waking, probably',
  promptCalling: '{elapsed}',
  promptReady: 'page ready',
};

/** The words on the site itself that lead here, and the overlay's two buttons. */
export const CHROME = {
  /** The quiet link at the foot of every page, in every ring. */
  link: 'The gatehouse',
  /** On the sign-in page, before the link. */
  signInLead: 'Not expected?',
  signInLink: 'Look around the gatehouse',
  skip: 'Skip',
  goIn: 'Go in',
  /** The heading over the room on its own page. */
  heading: 'The gatehouse',
  commandPlaceholder: 'look',
};
