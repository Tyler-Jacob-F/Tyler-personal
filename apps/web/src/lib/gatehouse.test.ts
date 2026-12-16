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
  type Direction,
  GATE_OPEN,
  ROOMS,
  type RoomId,
  SAY,
  SLEEPER,
  TRIGGERS,
} from '@/lib/gatehouse-world';
import type { TraceState } from '@/lib/trace';

const quiet: Facts = {
  loading: false,
  elapsedMs: 0,
  lastTrace: null,
  lastWakeMs: null,
  awake: false,
};
const loading: Facts = { ...quiet, loading: true, elapsedMs: 4_500 };
const mellon = TRIGGERS.find((trigger) => trigger.flag === GATE_OPEN)!;
const gate = ROOMS.gatehouse.closed!.north!;

/** Play a run of commands from the gate and return the last outcome. */
function play(commands: string[], { facts = quiet, flags = [GATE_OPEN] } = {}) {
  let game = startGame(flags);
  let outcome = act(game, 'exits', facts);
  for (const command of commands) {
    outcome = act(game, command, facts);
    game = outcome.game;
  }
  return outcome;
}
const shut = { flags: [] as string[] };
const said = (outcome: { lines: Array<{ text: string }> }) =>
  outcome.lines.map((line) => line.text).join('\n');

describe('the world', () => {
  it('has a way back from every room, every door leads somewhere, every lock has a key', () => {
    const opposite: Record<Direction, Direction> = {
      north: 'south',
      south: 'north',
      east: 'west',
      west: 'east',
      up: 'down',
      down: 'up',
    };
    const flags = new Set(TRIGGERS.map((trigger) => trigger.flag));
    for (const [id, room] of Object.entries(ROOMS) as Array<[RoomId, (typeof ROOMS)[RoomId]]>) {
      for (const [direction, to] of Object.entries(room.exits) as Array<[Direction, RoomId]>) {
        expect(ROOMS[to].exits[opposite[direction]], `${id} ${direction}`).toBe(id);
      }
      for (const closed of Object.values(room.closed ?? {})) expect(flags).toContain(closed.flag);
      if (room.door) expect(room.door.to).toMatch(/^\//);
    }
    for (const trigger of TRIGGERS) expect(ROOMS[trigger.room]).toBeDefined();
  });
});

describe('the gate', () => {
  it('is the one exit, shut, and says what is cut into it when examined', () => {
    expect(said(play(['exits'], shut))).toBe('[Exits: north (closed)]');
    const blocked = play(['north'], shut);
    expect(blocked.game.room).toBe('gatehouse');
    expect(said(blocked)).toBe(gate.text);
    for (const command of ['examine gate', 'look at the engraving', 'x door']) {
      expect(said(play([command], shut))).toContain('SPEAK, FRIEND, AND ENTER');
    }
    expect(said(play(['push gate'], shut))).toBe(SAY.pushGate);
  });

  it('opens to the word and to nothing else, however the word is said', () => {
    const wrong = play(['say friend'], shut);
    expect(said(wrong)).toBe('You say, “friend.”');
    expect(wrong.game.flags).toEqual([]);

    for (const command of ['say Mellon', 'say "mellon!"', "'mellon", 'SAY MELLON.']) {
      const opened = play([command], shut);
      expect(opened.game.flags, command).toEqual([GATE_OPEN]);
      expect(said(opened)).toContain(mellon.text);
    }
    expect(said(play(['say Mellon', 'say mellon'], shut))).toContain(mellon.again);
    expect(said(play(['say Mellon', 'exits'], shut))).toBe('[Exits: north]');
    expect(play(['say Mellon', 'north'], shut).game.room).toBe('courtyard');
    expect(said(play(['say Mellon', 'x gate'], shut))).toContain('stand open');
  });

  it('keeps what was said as it was typed, and the word does nothing in another room', () => {
    expect(said(play(['say Hello there, porter']))).toBe('You say, “Hello there, porter.”');
    expect(said(play(['say']))).toBe(SAY.sayWhat);
    const elsewhere = play(['n', 'say mellon'], { flags: [GATE_OPEN] });
    expect(elsewhere.lines).toHaveLength(1);
  });

  it('knocks for real only when nothing is already waiting, and only at the gate', () => {
    expect(play(['knock'], shut).effect).toEqual({ kind: 'knock' });
    expect(play(['knock'], { facts: loading }).effect).toBeUndefined();
    expect(said(play(['n', 'knock']))).toBe(SAY.knockElsewhere);
  });
});

describe('a room', () => {
  it('clears the screen when walked into, and prints name, description and exits', () => {
    const entered = play(['n']);
    expect(entered.clear).toBe(true);
    expect(entered.lines.map((line) => line.kind)).toEqual(['title', 'text', 'exits']);
    expect(entered.lines[0]!.text).toBe(ROOMS.courtyard.name);
    expect(entered.lines[2]!.text).toBe('[Exits: north east south west up down]');
    expect(play(['look']).clear).toBe(true);
    expect(play(['x notice']).clear).toBeUndefined();
    expect(play(['west']).clear).toBeUndefined();
    const kitchen = look({ ...startGame(), room: 'kitchen' }, quiet);
    expect(kitchen.at(-1)!.text).toBe('A door here is marked “Recipes”.');
  });
});

describe('the parser', () => {
  it('takes directions long, short and after "go", and refuses a wall', () => {
    expect(play(['n', 'east']).game.room).toBe('kitchen');
    expect(play(['north', 'go west']).game.room).toBe('scriptorium');
    expect(play(['n', 'go up the stairs']).game.room).toBe('battlements');
    expect(said(play(['west']))).toBe(SAY.noExit);
    expect(said(play(['south']))).toBe(SAY.southOfGate);
  });

  it('drops filler words and answers what it does not know', () => {
    expect(said(play(['look at the notice']))).toContain('THE KEEP');
    expect(said(play(['read notice']))).toContain('THE KEEP');
    expect(said(play(['x unicorn']))).toBe('You see no unicorn here.');
    expect(said(play(['dance']))).toBe(SAY.huh);
    expect(play(['   ']).lines).toEqual([]);
    expect(said(play(['who']))).toBe(SAY.who);
  });

  it('goes through a door to the place it stands for', () => {
    expect(play(['n', 'e', 'enter']).effect).toEqual({ kind: 'navigate', to: '/recipes' });
    expect(play(['n', 'n', 'open the door']).effect).toEqual({ kind: 'navigate', to: '/group' });
    expect(said(play(['enter']))).toBe(SAY.noDoor);
    expect(play(['leave']).effect).toEqual({ kind: 'leave' });
  });

  it('spins the wheel in the hall and nowhere else', () => {
    expect(said(play(['n', 'n', 'spin wheel']))).toBe(SAY.spin);
    expect(said(play(['spin']))).toBe(SAY.noWheel);
  });
});

describe('the lantern and the undercroft', () => {
  it('is dark below without the lantern, and the lantern can be carried, dropped and found', () => {
    const dark = play(['n', 'd']);
    expect(said(dark)).toContain(SLEEPER.dark);
    expect(said(play(['n', 'd', 'x database']))).toBe(SLEEPER.dark);

    expect(said(play(['pick up the lantern', 'i']))).toBe(SAY.carrying);
    expect(said(play(['take lantern', 'take lantern']))).toContain('already');
    expect(said(play(['take notice']))).toBe(SAY.cannotTake);
    const dropped = play(['take lamp', 'n', 'drop lamp', 'look']);
    expect(dropped.game.lantern).toBe('courtyard');
    expect(said(dropped)).toContain('lantern stands on the floor');
    expect(said(play(['i']))).toBe(SAY.empty);
  });

  it('finds the database as the last request found it', () => {
    const down = ['take lantern', 'n', 'd'];
    expect(said(play(down))).toContain(SLEEPER.asleep);
    expect(said(play(down, { facts: { ...quiet, awake: true } }))).toContain(SLEEPER.awake);
    expect(said(play(down, { facts: { ...quiet, awake: true, lastWakeMs: 14_200 } }))).toContain(
      '14.2 s',
    );
    expect(said(play([...down, 'listen']))).toBe(SAY.listenUndercroft);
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

  it('offers what can be done here and now, and never an answer or a shut exit', () => {
    expect(suggestions(startGame(), loading)).toEqual([
      'look',
      'examine gate',
      'read notice',
      'knock',
      'take lantern',
      'wait',
      'listen',
      'help',
    ]);
    expect(suggestions(startGame([GATE_OPEN]), quiet)).toContain('north');
    const hall = play(['n', 'n']).game;
    expect(suggestions(hall, quiet)).toEqual(['look', 'enter', 'spin wheel', 'south', 'help']);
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

  it('reads the wait, the request worth telling and whether the database is likely awake', () => {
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
    expect(facts).toMatchObject({
      loading: true,
      elapsedMs: 2_000,
      lastWakeMs: 14_000,
      awake: true,
    });
    // The slow one is the story, though a quick one came back after it.
    expect(facts.lastTrace).toEqual(traceLines(answered));
    expect(facts.lastTrace).toEqual([
      'GET /api/me · 200 in 15.0 s',
      '  you (Browser): 200 in 15.0 s',
      '  the road and the gate (CloudFront · API Gateway): 100 ms',
      '  the porter (Lambda): 100 ms · cold start',
      '  the undercroft (Aurora): 14.8 s · woke in 14.0 s',
    ]);
    // Six minutes on, the cluster has paused again.
    expect(factsFrom({ ...base, requests: [answered] }, now + 6 * 60_000).awake).toBe(false);
  });
});
