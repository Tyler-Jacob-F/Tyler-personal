/**
 * Every word the gatehouse says (docs/DESIGN-VALUES.md "The gatehouse"): the rooms, what is
 * in them, the puzzles, the answers to commands, and the lines heard while the house wakes. The engine in lib/gatehouse.ts holds no prose. This file is Tyler's to
 * rewrite; the first draft is a placeholder in a plain voice. `{braces}` are filled in by
 * the engine with real figures.
 */
export type RoomId =
  'gatehouse' | 'courtyard' | 'kitchen' | 'scriptorium' | 'hall' | 'battlements' | 'undercroft';

export type Direction = 'north' | 'south' | 'east' | 'west' | 'up' | 'down';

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
  exits: Partial<Record<Direction, RoomId>>;
  /** Exits that begin shut. */
  closed?: Partial<Record<Direction, Closed>>;
  /** A room that is also a place on the site: `enter` goes there. */
  door?: { label: string; to: string };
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
    text: 'A square stone room under the gate tower, at the end of the only road. The north wall is a gate of grey stone, shut, with something cut into it. A notice is nailed beside the porter’s hatch.',
    exits: { north: 'courtyard' },
    closed: {
      north: { flag: GATE_OPEN, text: 'The gate is shut, and has no handle, latch or keyhole.' },
    },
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
        text: 'THE KEEP. A personal system of record: recipes, a commonplace book, a small group’s week. Nothing here is always on except a database, and it sleeps. Knock, and wait.',
      },
      {
        names: ['hatch', 'porter'],
        text: 'A wooden hatch at head height, shut. Knocking is how you find out who is behind it.',
      },
      {
        names: ['road'],
        text: 'One road, and you are at the end of it.',
      },
    ],
  },
  courtyard: {
    name: 'The Courtyard',
    text: 'An open yard inside the walls, flagged and swept. The kitchen is east and the scriptorium west; the hall stands to the north. A stair climbs the wall to the battlements, and another goes down under the hall.',
    exits: {
      south: 'gatehouse',
      east: 'kitchen',
      west: 'scriptorium',
      north: 'hall',
      up: 'battlements',
      down: 'undercroft',
    },
    things: [
      {
        names: ['well', 'bucket'],
        text: 'A well. The bucket is dry: nothing is drawn here until someone asks for it.',
      },
      { names: ['stair', 'stairs'], text: 'One goes up, one goes down.' },
    ],
  },
  kitchen: {
    name: 'The Kitchen',
    text: 'A long kitchen, still warm from yesterday. Recipes are pinned in rows along one wall, each with its earlier versions pinned underneath. Nothing is scraped off; a change goes on top.',
    exits: { west: 'courtyard' },
    door: { label: 'Recipes', to: '/recipes' },
    things: [
      {
        names: ['recipes', 'recipe', 'wall', 'versions'],
        text: 'Each card has a line at the bottom saying what changed and when. Some are marked proven, which means somebody ate it.',
      },
      { names: ['fire', 'hearth', 'stove'], text: 'Banked. It would not take much.' },
    ],
  },
  scriptorium: {
    name: 'The Scriptorium',
    text: 'A small room with one desk and good light. Two books lie open: one of Scripture, kept by reference only, and one of things other people said well. Each morning one of each is set out, chosen by the date and nothing else.',
    exits: { east: 'courtyard' },
    door: { label: 'The commonplace book', to: '/commonplace' },
    things: [
      {
        names: ['books', 'book', 'scripture', 'quotes', 'commonplace'],
        text: 'No agent picks the day’s page and no button draws another. The date does it, the same on every desk.',
      },
      { names: ['desk'], text: 'Tidy. One pen.' },
    ],
  },
  hall: {
    name: 'The Hall',
    text: 'The hall: a long table and more chairs than match. A sign-up sheet is tacked by the door and this week’s guide lies on the table. A wheel of fortune leans against the far wall, ten wedges, well used.',
    exits: { south: 'courtyard' },
    door: { label: 'The group', to: '/group' },
    things: [
      {
        names: ['wheel'],
        text: 'Ten wedges, one for each translation. It has opinions about the King James.',
      },
      {
        names: ['sheet', 'signup', 'sign-up'],
        text: 'Names against dates: who brings what, who has the children.',
      },
      { names: ['guide', 'table'], text: 'This week’s guide, folded once.' },
      { names: ['chairs', 'chair'], text: 'Every one of them has been somebody’s.' },
    ],
  },
  battlements: {
    name: 'The Battlements',
    text: 'The top of the wall. From here the whole place is laid out: five stacks, one domain, two doors, one road in. A plan of it is cut into the parapet.',
    exits: { down: 'courtyard' },
    door: { label: 'How it is built', to: '/stack' },
    things: [
      {
        names: ['plan', 'parapet', 'stacks', 'view'],
        text: 'CloudFront at the road, API Gateway at the gate, a Lambda behind each hatch, Aurora in the undercroft. Nothing is running that nobody asked for.',
      },
    ],
  },
  undercroft: {
    name: 'The Undercroft',
    text: 'A low vault under the hall, cool and dry. The database lies along the far wall, larger than the room ought to hold.',
    exits: { up: 'courtyard' },
    things: [],
  },
};

/** The one thing that can be carried, and where it starts. */
export const LANTERN = {
  names: ['lantern', 'lamp', 'light'],
  home: 'gatehouse' as RoomId,
  atHome: 'A lantern hangs on a hook by the door.',
  dropped: 'A lantern stands on the floor.',
  text: 'A tin lantern with a stub of candle. It works.',
  take: 'You take the lantern down from its hook.',
  takeAgain: 'You pick the lantern up.',
  drop: 'You set the lantern down.',
  have: 'You already have it.',
};

/** The database, as the undercroft finds it. `{wake}` is how long the last resume took. */
export const SLEEPER = {
  names: ['database', 'aurora', 'sleeper', 'beast', 'wall'],
  dark: 'It is pitch dark. Something large is breathing down here, slowly. You would want a light.',
  stirring: 'It is turning over. Somebody upstairs has asked it for something.',
  woke: 'It is awake. It took {wake} to get up the last time it was called, and it has not forgotten.',
  awake: 'It is awake, and watching you without much interest.',
  asleep:
    'It is asleep, as far as you can tell. It lies down after five minutes of quiet and gets up when someone asks it for something, which takes it about fifteen seconds.',
  examine:
    'Postgres, on Aurora Serverless. It costs nothing while it sleeps, which is why it is allowed to.',
};

export const SAY = {
  help: 'look · examine <thing> · say <words> · north south east west up down · exits · take · drop · inventory · knock · wait · listen · enter · who · trace · clear · leave',
  huh: 'Huh? Type “help” for what works here.',
  noSuchThing: 'You see no {noun} here.',
  examineWhat: 'Examine what?',
  takeWhat: 'Take what?',
  cannotTake: 'That stays where it is.',
  notCarrying: 'You are not carrying that.',
  noExit: 'You cannot go that way.',
  southOfGate: 'The road goes back the way you came. You have only just arrived.',
  exits: '[Exits: {exits}]',
  noExits: '[Exits: none]',
  closed: '{direction} (closed)',
  say: 'You say, “{words}”',
  sayWhat: 'Say what?',
  who: 'You, and whatever is in the undercroft.',
  empty: 'You are carrying nothing.',
  carrying: 'You are carrying a lantern.',
  door: 'A door here is marked “{label}”.',
  enter: 'You go through the door marked “{label}”.',
  noDoor: 'There is no door to go through here.',
  knockWaiting: 'You knock. It carries a long way down. Nothing hurries.',
  knock: 'You knock on the porter’s hatch.',
  knockElsewhere: 'There is nothing here to knock on.',
  wait: 'Time passes.',
  waitLoading: 'Time passes: {elapsed} of it, so far, while the house wakes.',
  listen: 'Wind in the gate tower. Nothing else.',
  listenLoading: 'Somewhere below, something heavy shifts and settles.',
  listenUndercroft: 'Slow breathing.',
  spin: 'You give it a push. It goes round hard and long and lands where it likes. It only counts on the night.',
  noWheel: 'There is nothing here to spin.',
  noTrace: 'Nothing has gone out to the house yet. Knock at the gatehouse.',
  pushGate: 'It does not move. It is not that kind of gate.',
  leave: 'You step back out of the story.',
  magic: 'Nothing happens.',
};

/**
 * The house waking, heard from whatever room the player is in: one line at a time, the way
 * a MUD echoes weather to a zone. The figures live in the prompt and behind `trace`.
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
  known: 'The hatch slides open, and shuts again. You are known here.',
  unknown: 'The hatch slides open. A long look; it shuts. You are not in the book.',
  silent: 'Nobody comes to the hatch.',
};
