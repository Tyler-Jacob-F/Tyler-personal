import {
  act,
  describe as look,
  type Facts,
  factsFrom,
  startGame,
  suggestions,
} from '@/lib/gatehouse';
import { GATE, type Direction, ROOMS, type RoomId, SAY, SLEEPER } from '@/lib/gatehouse-world';
import type { TraceState } from '@/lib/trace';

const quiet: Facts = {
  loading: false,
  elapsedMs: 0,
  lastSummary: null,
  lastWakeMs: null,
  awake: false,
};
const loading: Facts = { ...quiet, loading: true, elapsedMs: 4_500 };

/** Play a run of commands from the gate and return the last outcome. */
function play(commands: string[], facts = quiet) {
  let game = startGame();
  let outcome = act(game, 'look', facts);
  for (const command of commands) {
    outcome = act(game, command, facts);
    game = outcome.game;
  }
  return outcome;
}
const said = (outcome: { lines: Array<{ text: string }> }) =>
  outcome.lines.map((line) => line.text).join('\n');

describe('the world', () => {
  it('has a way back from every room, and every door leads somewhere on the site', () => {
    const opposite: Record<Direction, Direction> = {
      north: 'south',
      south: 'north',
      east: 'west',
      west: 'east',
      up: 'down',
      down: 'up',
    };
    for (const [id, room] of Object.entries(ROOMS) as Array<[RoomId, (typeof ROOMS)[RoomId]]>) {
      for (const [direction, to] of Object.entries(room.exits) as Array<[Direction, RoomId]>) {
        expect(ROOMS[to].exits[opposite[direction]], `${id} ${direction}`).toBe(id);
      }
      if (room.door) expect(room.door.to).toMatch(/^\//);
    }
  });
});

describe('the gate', () => {
  it('is down exactly while a page is waiting, and says how long', () => {
    expect(said({ lines: look(startGame(), loading) })).toContain(GATE.down);
    expect(said({ lines: look(startGame(), quiet) })).toContain(GATE.up);
    const blocked = play(['north'], loading);
    expect(blocked.game.room).toBe('gatehouse');
    expect(said(blocked)).toBe(GATE.blocked);
    expect(said(play(['examine the portcullis'], loading))).toContain('4.5 s');
    expect(play(['n']).game.room).toBe('courtyard');
  });

  it('knocks for real only when nothing is already waiting, and only at the gate', () => {
    expect(play(['knock']).effect).toEqual({ kind: 'knock' });
    expect(play(['knock'], loading).effect).toBeUndefined();
    expect(said(play(['n', 'knock']))).toBe(SAY.knockElsewhere);
  });
});

describe('the parser', () => {
  it('takes directions long, short and after "go", and refuses a wall', () => {
    expect(play(['n', 'east']).game.room).toBe('kitchen');
    expect(play(['north', 'go west']).game.room).toBe('scriptorium');
    expect(play(['n', 'go up the stairs']).game.room).toBe('battlements');
    expect(play(['n', 'up']).game.room).toBe('battlements');
    expect(said(play(['west']))).toBe(SAY.noExit);
    expect(said(play(['south']))).toBe(SAY.southOfGate);
  });

  it('drops filler words and answers what it does not know', () => {
    expect(said(play(['look at the notice']))).toContain('THE KEEP');
    expect(said(play(['read notice']))).toContain('THE KEEP');
    expect(said(play(['x unicorn']))).toBe('You see no unicorn here.');
    expect(said(play(['dance']))).toBe(SAY.huh);
    expect(play(['   ']).lines).toEqual([]);
    expect(said(play(['exits']))).toBe('Exits: north.');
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
    expect(said(play(down, { ...quiet, awake: true }))).toContain(SLEEPER.awake);
    expect(said(play(down, { ...quiet, awake: true, lastWakeMs: 14_200 }))).toContain('14.2 s');
    expect(said(play([...down, 'listen']))).toBe(SAY.listenUndercroft);
  });
});

describe('trace and suggestions', () => {
  it('prints the last request as a note, or says there is none', () => {
    expect(said(play(['trace']))).toBe(SAY.noTrace);
    const traced = play(['trace'], { ...quiet, lastSummary: 'GET /api/me · 200 in 40 ms' });
    expect(traced.lines).toEqual([{ kind: 'note', text: 'GET /api/me · 200 in 40 ms' }]);
  });

  it('offers what can be done here and now', () => {
    expect(suggestions(startGame(), loading)).toEqual([
      'look',
      'wait',
      'listen',
      'knock',
      'read notice',
      'take lantern',
      'north',
      'help',
    ]);
    const hall = play(['n', 'n']).game;
    expect(suggestions(hall, quiet)).toEqual(['look', 'enter', 'spin wheel', 'south', 'help']);
  });
});

describe('factsFrom', () => {
  const now = 1_000_000;
  const base: TraceState = { requests: [], waiting: 0, waitingSince: null };

  it('reads the wait, the last answer and whether the database is likely still awake', () => {
    expect(factsFrom(base, now)).toEqual(quiet);
    const answered = {
      id: 1,
      method: 'GET',
      path: '/api/me',
      startedAt: now - 20_000,
      endedAt: now - 5_000,
      status: 200,
      server: { fn: 14_900, db: 14_800, wake: 14_000, cold: true },
    };
    const facts = factsFrom({ requests: [answered], waiting: 1, waitingSince: now - 2_000 }, now);
    expect(facts).toMatchObject({
      loading: true,
      elapsedMs: 2_000,
      lastWakeMs: 14_000,
      awake: true,
    });
    expect(facts.lastSummary).toContain('200 in 15.0 s');
    // Six minutes on, the cluster has paused again.
    expect(factsFrom({ ...base, requests: [answered] }, now + 6 * 60_000).awake).toBe(false);
  });
});
