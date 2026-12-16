import {
  act,
  describe as look,
  type Facts,
  factsFrom,
  startGame,
  suggestions,
  traceLines,
} from '@/lib/gatehouse';
import {
  GATE_OPEN,
  GATE_SEEN,
  ITEMS,
  PEACH_PICKED,
  ROOMS,
  SAY,
  TITLE,
  TRIGGERS,
  UNBUILT,
} from '@/lib/gatehouse-world';
import type { TraceState } from '@/lib/trace';

const quiet: Facts = { loading: false, elapsedMs: 0, lastTrace: null };
const loading: Facts = { ...quiet, loading: true, elapsedMs: 4_500 };
const pick = TRIGGERS.find((trigger) => trigger.flag === PEACH_PICKED)!;
const eat = TRIGGERS.find((trigger) => trigger.flag === GATE_OPEN)!;
const gate = ROOMS.gatehouse.closed!.west!;
const ENGRAVING = 'Ede, amice, et intra.';

/** Play a run of commands from the gate, shut unless `open`, and return the last outcome. */
function play(commands: string[], { facts = quiet, open = false } = {}) {
  let game = startGame(open ? [GATE_OPEN] : []);
  let outcome = act(game, 'exits', facts);
  for (const command of commands) {
    outcome = act(game, command, facts);
    game = outcome.game;
  }
  return outcome;
}
const opened = { open: true };
const said = (outcome: { lines: Array<{ text: string }> }) =>
  outcome.lines.map((line) => line.text).join('\n');

describe('the world', () => {
  it('has a key for every lock, a room for every trigger, and a tower that fits a phone', () => {
    const flags = new Set(TRIGGERS.map((trigger) => trigger.flag));
    for (const room of Object.values(ROOMS)) {
      for (const closed of Object.values(room.closed ?? {})) expect(flags).toContain(closed.flag);
      for (const to of Object.values(room.exits)) {
        expect(to === UNBUILT || to in ROOMS, String(to)).toBe(true);
      }
    }
    for (const trigger of TRIGGERS) {
      expect(ROOMS[trigger.room]).toBeDefined();
      if (trigger.needs) expect(flags).toContain(trigger.needs.flag);
    }
    for (const item of ITEMS) expect(flags).toContain(item.from);
    for (const row of TITLE.art) expect(row.length).toBeLessThan(30);
  });
});

describe('the room', () => {
  it('prints as a MUD prints one: name, description, exits', () => {
    const lines = look(startGame());
    expect(lines.map((line) => line.kind)).toEqual(['title', 'text', 'exits']);
    expect(lines[0]!.text).toBe(ROOMS.gatehouse.name);
    expect(lines[2]!.text).toBe('[Exits: west (closed)]');
    expect(play(['look']).clear).toBe(true);
    expect(play(['clear']).clear).toBe(true);
    expect(play(['x notice']).clear).toBeUndefined();
  });
});

describe('the gate', () => {
  it('is the one exit, shut, and says what is cut into it when examined', () => {
    for (const command of ['west', 'w', 'go west', 'enter', 'in', 'go in']) {
      const blocked = play([command]);
      expect(said(blocked), command).toBe(gate.text);
    }
    for (const command of ['examine gate', 'look at the engraving', 'x door', 'read inscription']) {
      expect(said(play([command])), command).toContain(ENGRAVING);
    }
    expect(said(play(['x peach']))).toContain(ENGRAVING);
    expect(said(play(['push gate']))).toBe(SAY.pushGate);
    expect(said(play(['touch the wall']))).toBe(SAY.pushGate);
    expect(said(play(['touch gate'], opened))).toBe('The way is open.');
    expect(play(['x gate']).game.flags).toEqual([GATE_SEEN]);
    expect(said(play(['north']))).toBe(SAY.noExit);
  });

  it('gives up its peach, however it is taken, and only once', () => {
    for (const command of ['take peach', 'pick the peach', 'pluck peach', 'pick up the peach']) {
      const picked = play([command]);
      expect(picked.game.flags, command).toEqual([PEACH_PICKED]);
      expect(said(picked)).toBe(pick.text);
    }
    expect(said(play(['take peach', 'take peach']))).toBe(pick.again);
    expect(said(play(['take peach', 'i']))).toBe('You are carrying a ripe peach.');
    expect(said(play(['take peach', 'x peach']))).toBe(ITEMS[0]!.text);
    // Picked, not eaten: the gate is still shut.
    expect(said(play(['take peach', 'west']))).toBe(gate.text);
  });

  it('opens when the peach is eaten, and not before it is picked', () => {
    const early = play(['eat peach']);
    expect(said(early)).toBe(eat.needs!.text);
    expect(early.game.flags).toEqual([]);

    const through = play(['take peach', 'eat the peach']);
    expect(through.game.flags).toEqual([PEACH_PICKED, GATE_OPEN]);
    expect(said(through)).toBe(eat.text);
    const after = ['take peach', 'eat peach'];
    expect(said(play([...after, 'eat peach']))).toBe(eat.again);
    expect(said(play([...after, 'exits']))).toBe('[Exits: west]');
    expect(said(play([...after, 'x gate']))).toBe('The way is open.');
    expect(said(play([...after, 'i']))).toBe(SAY.empty);
  });

  it('is not moved by words, and other things are not for eating', () => {
    const spoken = play(['say Mellon']);
    expect(said(spoken)).toBe('You say, “Mellon.”');
    expect(spoken.game.flags).toEqual([]);
    expect(said(play(['say Hello there, porter']))).toBe('You say, “Hello there, porter.”');
    expect(said(play(['say']))).toBe(SAY.sayWhat);
    expect(said(play(['eat']))).toBe(SAY.eatWhat);
    expect(said(play(['eat notice']))).toBe(SAY.cannotEat);
    expect(said(play(['eat unicorn']))).toBe('You see no unicorn here.');
  });
});

describe('beyond the gate', () => {
  it('is under construction, whichever way on is tried', () => {
    for (const command of ['west', 'enter', 'go in', 'north', 'e', 'up', 'down']) {
      const outcome = play([command], opened);
      expect(said(outcome), command).toBe(SAY.construction);
      expect(outcome.game.room).toBe('gatehouse');
      expect(outcome.clear).toBeUndefined();
    }
    expect(said(play(['south'], opened))).toBe(SAY.southOfGate);
    expect(said(play(['south']))).toBe(SAY.southOfGate);
  });
});

describe('the parser', () => {
  it('drops filler words, answers what it does not know, and knows when to leave', () => {
    expect(said(play(['look at the notice']))).toContain('THE KEEP');
    expect(said(play(['x unicorn']))).toBe('You see no unicorn here.');
    expect(said(play(['take notice']))).toBe(SAY.cannotTake);
    expect(said(play(['i']))).toBe(SAY.empty);
    expect(said(play(['who']))).toBe(SAY.who);
    expect(said(play(['dance']))).toBe(SAY.huh);
    expect(said(play(['xyzzy']))).toBe(SAY.magic);
    expect(play(['   ']).lines).toEqual([]);
    expect(play(['leave']).effect).toEqual({ kind: 'leave' });
    expect(said(play(['wait'], { facts: loading }))).toContain('4.5 s');
    expect(said(play(['listen'], { facts: loading }))).toBe(SAY.listenLoading);
  });
});

describe('trace and suggestions', () => {
  it('prints the request worth telling about station by station, or says there is none', () => {
    expect(said(play(['trace']))).toBe(SAY.noTrace);
    const traced = play(['score'], {
      facts: { ...quiet, lastTrace: ['GET /api/me · 200 in 40 ms'] },
    });
    expect(traced.lines).toEqual([{ kind: 'note', text: 'GET /api/me · 200 in 40 ms' }]);
  });

  it('offers a puzzle step only once what it is done to has been seen', () => {
    const chips = (commands: string[]) => suggestions(play(commands).game, quiet);
    expect(chips([])).not.toContain('take peach');
    expect(chips(['x gate'])).toContain('take peach');
    expect(chips(['x gate'])).not.toContain('eat peach');
    expect(chips(['x gate', 'take peach'])).toContain('eat peach');
    expect(chips(['x gate', 'take peach'])).not.toContain('take peach');
    expect(chips(['x gate', 'take peach', 'eat peach'])).toEqual([
      'look',
      'examine gate',
      'examine notice',
      'west',
      'help',
    ]);
  });

  it('offers what can be done here and now, and never a shut exit', () => {
    expect(suggestions(startGame(), loading)).toEqual([
      'look',
      'examine gate',
      'examine notice',
      'wait',
      'listen',
      'help',
    ]);
    expect(suggestions(startGame([GATE_OPEN]), quiet)).toEqual([
      'look',
      'examine gate',
      'examine notice',
      'west',
      'help',
    ]);
  });
});

describe('factsFrom', () => {
  const now = 1_000_000;
  const base: TraceState = { requests: [], waiting: 0, waitingSince: null };
  const answered = {
    id: 1,
    method: 'GET',
    path: '/api/me',
    startedAt: now - 20_000,
    endedAt: now - 5_000,
    status: 200,
    server: { fn: 14_900, db: 14_800, wake: 14_000, cold: true },
  };

  it('reads the wait and the request worth telling', () => {
    expect(factsFrom(base, now)).toEqual(quiet);
    const quick = {
      ...answered,
      id: 2,
      startedAt: now - 4_000,
      endedAt: now - 3_960,
      server: undefined,
    };
    const facts = factsFrom(
      { requests: [answered, quick], waiting: 1, waitingSince: now - 2_000 },
      now,
    );
    expect(facts).toMatchObject({ loading: true, elapsedMs: 2_000 });
    // The slow one is the story, though a quick one came back after it.
    expect(facts.lastTrace).toEqual(traceLines(answered));
    expect(facts.lastTrace).toEqual([
      'GET /api/me · 200 in 15.0 s',
      '  you (Browser): 200 in 15.0 s',
      '  the road and the gate (CloudFront · API Gateway): 100 ms',
      '  the porter (Lambda): 100 ms · cold start',
      '  the undercroft (Aurora): 14.8 s · woke in 14.0 s',
    ]);
  });
});
