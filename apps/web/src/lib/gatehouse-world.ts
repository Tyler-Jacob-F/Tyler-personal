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
  /** A flag set once this has been looked at, for a trigger's `hint`. */
  seen?: string;
  /** By a flag: `set` stands in place of the text, `unset` is a sentence added to it. */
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
 * A puzzle step: do the thing in the room and the flag is set. Flags are remembered by the
 * browser, so a gate opened once stays open. Add an easter egg by adding a trigger here
 * and something for its flag to change (a closed exit, a thing's state, an item carried).
 */
export interface Trigger {
  room: RoomId;
  verb: 'say' | 'take' | 'eat';
  /** What it is done to, or the words to say: lower case, any of these. */
  words: string[];
  /** Once this flag is set the step is offered as a chip, for a phone. Never before. */
  hint?: string;
  /** A flag that must be set first, and what is said when it is not. */
  needs?: { flag: string; text: string };
  flag: string;
  text: string;
  /** What doing it again says. */
  again: string;
}

/** Something carried: held from the moment one flag is set until another is. */
export interface Item {
  names: string[];
  /** As the inventory lists it. */
  name: string;
  text: string;
  from: string;
  until?: string;
}

export const GATE_SEEN = 'gate-seen';
export const PEACH_PICKED = 'peach-picked';
export const GATE_OPEN = 'gate-open';

export const TRIGGERS: Trigger[] = [
  {
    room: 'gatehouse',
    verb: 'take',
    words: ['peach', 'fruit'],
    hint: GATE_SEEN,
    flag: PEACH_PICKED,
    text: 'Your fingers expect to encounter cold granite, but instead you feel the soft, fuzzy flesh of a ripe peach as they sink within the stone. You pluck it with a slight effort and a soft *snap*, and the fruit comes away in your hand. Color suffuses the stone fruit and its grey melts away like ice before a summer breeze, revealing a riot of pink and yellow.',
    // Placeholder: Tyler to write.
    again: 'You have already picked the peach.',
  },
  {
    room: 'gatehouse',
    verb: 'eat',
    words: ['peach', 'fruit'],
    hint: PEACH_PICKED,
    // Placeholder: Tyler to write.
    needs: { flag: PEACH_PICKED, text: 'You have no peach to eat.' },
    flag: GATE_OPEN,
    text: 'You bite into the peach and find it in perfect ripeness, the nectar a sweet fire. The breeze picks up again, and this time you are not deceived as you watch the peach leaves dance in the wind for a moment. Then the entirety of the stone wall fades from view, leaving the gate open and welcoming.',
    // Placeholder: Tyler to write.
    again: 'The peach is gone, and the way is open.',
  },
];

export const ITEMS: Item[] = [
  {
    names: ['peach', 'fruit'],
    // Placeholder: Tyler to write.
    name: 'a ripe peach',
    // Placeholder: Tyler to write.
    text: 'A ripe peach, soft and fuzzy, heavy in the hand.',
    from: PEACH_PICKED,
    until: GATE_OPEN,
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
    text: 'You stand in a square stone room beneath the gate tower. A sturdy iron brazier sits perpetually lit, driving off both shadows and the chill. The western wall is grey stone with something cut into it, and a notice is nailed up beside it.',
    exits: { west: UNBUILT },
    closed: {
      west: { flag: GATE_OPEN, text: 'The way is shut: the wall has no handle, latch or keyhole.' },
    },
    inward: 'west',
    things: [
      {
        names: [
          'gate',
          'door',
          'doors',
          'engraving',
          'inscription',
          'wall',
          'granite',
          'stone',
          'tree',
          'sun',
          'phrase',
          'latin',
          'peach',
          'fruit',
        ],
        text: 'A gate should stand here. Instead you are met with a seamless wall of smooth granite, the surface broken by an intricate engraving — a laden peach tree stands beneath a stylized sun. A breeze tickles the back of your neck and you can almost see the leaves ripple and smell the sweet nectar. A Latin phrase is carved in an arch over the highest bough — “Ede, amice, et intra.”',
        seen: GATE_SEEN,
        state: {
          flag: GATE_OPEN,
          set: 'The way is open.',
          unset: 'There is no handle, and pushing does nothing.',
        },
      },
      {
        names: ['notice', 'sign', 'paper'],
        text: 'THE KEEP. A personal system of record: recipes, writing, reading, and organization. Still under active construction.',
      },
      {
        names: ['brazier', 'fire', 'coals'],
        // Placeholder: Tyler to write.
        text: 'An iron brazier, its coals burning low and steady.',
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
  help: 'look · examine <thing> · take <thing> · eat <thing> · say <words> · north south east west up down · exits · inventory · wait · listen · who · trace · clear · leave',
  huh: 'Huh? Type “help” for what works here.',
  noSuchThing: 'You see no {noun} here.',
  examineWhat: 'Examine what?',
  takeWhat: 'Take what?',
  cannotTake: 'That stays where it is.',
  // Placeholder: Tyler to write.
  eatWhat: 'Eat what?',
  // Placeholder: Tyler to write.
  cannotEat: 'That is not for eating.',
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
  // Placeholder: Tyler to write.
  carrying: 'You are carrying {items}.',
  wait: 'Time passes.',
  waitLoading: 'Time passes: {elapsed} of it, so far, while the house wakes.',
  listen: 'Wind in the gate tower. Nothing else.',
  listenLoading: 'Somewhere below, something heavy shifts and settles.',
  noTrace: 'Nothing has gone out to the house yet.',
  // Placeholder: Tyler to write. The nudge toward the first step.
  pushGate:
    'The granite is cold and does not move. Only the carved fruit seems to give a little under your fingers.',
  leave: 'You step back out of the story.',
  magic: 'Nothing happens.',
};

/**
 * The house waking, heard in the room one line at a time, the way a MUD echoes weather to
 * a zone. The figures live in the prompt and behind `trace`.
 */
export const NARRATION = {
  asleep: 'The house is dark, but it will soon awaken.',
  porter: 'The porter is looking for your name in the book.',
  /** Seconds of waiting, and the line that is heard once that many have passed. */
  stirring: [
    [3, 'A lantern flickers on in an upper window.'],
    [
      8,
      'The bustling sound of unseen hands replaces the silence; the Keep is almost ready to receive visitors.',
    ],
    [15, 'Footsteps on a stair, unhurried.'],
    [24, 'Succulent smells begin to drift on the air from a kitchen deep within.'],
    [35, 'It has been a long sleep. Still coming.'],
  ] as Array<[number, string]>,
  stillWaking: 'A voice from high above: “I’ll be with you in a moment.”',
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
