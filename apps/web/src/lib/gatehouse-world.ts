/**
 * Every word the gatehouse says (docs/DESIGN-VALUES.md "The gatehouse"): the rooms, what is
 * in them, the answers to commands, and the lines the loading screen speaks while a
 * request is out. The engine in lib/gatehouse.ts holds no prose. This file is Tyler's to
 * rewrite; the first draft is a placeholder in a plain voice. `{braces}` are filled in by
 * the engine with real figures.
 */
export type RoomId =
  'gatehouse' | 'courtyard' | 'kitchen' | 'scriptorium' | 'hall' | 'battlements' | 'undercroft';

export type Direction = 'north' | 'south' | 'east' | 'west' | 'up' | 'down';

export interface Thing {
  /** Every noun that means this thing; the first is how it is listed. */
  names: string[];
  text: string;
}

export interface Room {
  name: string;
  text: string;
  exits: Partial<Record<Direction, RoomId>>;
  /** A room that is also a place on the site: `enter` goes there. */
  door?: { label: string; to: string };
  things: Thing[];
}

export const START: RoomId = 'gatehouse';

export const ROOMS: Record<RoomId, Room> = {
  gatehouse: {
    name: 'The Gatehouse',
    text: 'A square stone room under the gate tower. The gate is to the north; the road runs south, the way you came. A notice is nailed beside the porter’s hatch.',
    exits: { north: 'courtyard' },
    things: [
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

/** The gate is the loading state: down while a page is waiting, up when it is not. */
export const GATE = {
  names: ['gate', 'portcullis', 'grille'],
  down: 'The portcullis is down.',
  up: 'The portcullis is up, and the way north is open.',
  examineDown:
    'Iron, and heavier than it needs to be. It comes up when the house answers, not before. You have waited {elapsed}.',
  examineUp: 'Raised into the ceiling. It will come down again when the house goes quiet.',
  blocked: 'The portcullis is down. It rises when the page behind it is ready.',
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
  help: 'look · examine <thing> · north south east west up down · exits · take · drop · inventory · knock · wait · listen · enter · trace · leave',
  huh: 'Huh? Type “help” for what works here.',
  noSuchThing: 'You see no {noun} here.',
  examineWhat: 'Examine what?',
  takeWhat: 'Take what?',
  cannotTake: 'That stays where it is.',
  notCarrying: 'You are not carrying that.',
  noExit: 'You cannot go that way.',
  southOfGate: 'The road goes back the way you came. You have only just arrived.',
  exits: 'Exits: {exits}.',
  noExits: 'There is no way on from here.',
  empty: 'You are carrying nothing.',
  carrying: 'You are carrying a lantern.',
  door: 'A door here is marked “{label}”.',
  enter: 'You go through the door marked “{label}”.',
  noDoor: 'There is no door to go through here.',
  knockWaiting: 'You knock. It carries a long way down. Nothing hurries.',
  knock: 'You knock on the porter’s hatch.',
  knockElsewhere: 'There is nothing here to knock on.',
  wait: 'Time passes.',
  waitLoading: 'Time passes. {elapsed} of it, so far.',
  listen: 'Wind in the gate tower. Nothing else.',
  listenLoading: 'Somewhere below, something heavy shifts and settles.',
  listenUndercroft: 'Slow breathing.',
  spin: 'You give it a push. It goes round hard and long and lands where it likes. It only counts on the night.',
  noWheel: 'There is nothing here to spin.',
  noTrace: 'Nothing has gone out to the house yet. Knock at the gatehouse.',
  leave: 'You step back out of the story.',
  magic: 'Nothing happens.',
};

/** What the loading screen says, in order, while a page waits. Each has a real note under it. */
export const NARRATION = {
  arrive: 'You come up the road to the Keep.',
  call: 'You call up to the gate.',
  porter: 'The porter is looking for your name in the book.',
  /** Seconds of waiting, and the line that is spoken once that many have passed. */
  stirring: [
    [3, 'No answer yet. Somewhere under the hall, something large turns over in its sleep.'],
    [8, 'A chain shifts in the dark. Whatever it is, it is getting up.'],
    [15, 'Footsteps on a stair, unhurried.'],
    [24, 'A light moves behind the hatch.'],
    [35, 'It has been a long sleep. Still coming.'],
  ] as Array<[number, string]>,
  stirringNote: 'no answer after {elapsed}; the database pauses when idle and is resuming',
  stillWaking: 'A voice through the hatch: “Still getting up. Ask again.” You ask again.',
  open: 'The portcullis rises.',
  stay: 'The page is ready behind you. Type “leave” to go in, or stay and look around.',
  shut: 'The gate stays shut. The page will say why.',
  restored: 'your session was restored in {elapsed}',
  waited: 'ready after {elapsed}',
  gaveUp: 'gave up after {elapsed}',
  shell: 'the page itself arrived from CloudFront in {shell}',
  known: 'The hatch slides open, and shuts again. You are known here.',
  unknown: 'The hatch slides open. A long look; it shuts. You are not in the book.',
  silent: 'Nobody comes to the hatch.',
};
