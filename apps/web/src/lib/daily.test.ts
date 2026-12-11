import { addDays } from '@/lib/dates';
import { drawFor, hash } from '@/lib/daily';

const id = (item: string) => item;
const ten = Array.from({ length: 10 }, (_, i) => `item-${i}`);

describe('the day’s draw', () => {
  it('is nothing from nothing and the only one from one', () => {
    expect(drawFor([], '2026-12-10', id)).toBeNull();
    expect(drawFor(['only'], '2026-12-10', id)).toBe('only');
    expect(drawFor(['only'], '2026-12-11', id)).toBe('only');
  });

  it('is the same all day, on every device, whatever order the list came in', () => {
    const first = drawFor(ten, '2026-12-10', id);
    expect(drawFor([...ten].reverse(), '2026-12-10', id)).toBe(first);
    expect(drawFor(ten, '2026-12-10', id)).toBe(first);
  });

  it('never shows the same one two days running, and reaches every item in time', () => {
    const seen = new Set<string>();
    let previous: string | null = null;
    let date = '2026-01-01';
    for (let i = 0; i < 365; i++) {
      const drawn = drawFor(ten, date, id)!;
      expect(drawn).not.toBe(previous);
      seen.add(drawn);
      previous = drawn;
      date = addDays(date, 1);
    }
    expect(seen.size).toBe(ten.length);
  });

  it('is even: over many days no item is drawn much more than its share', () => {
    const counts = new Map<string, number>();
    let date = '2020-01-01';
    for (let i = 0; i < 3000; i++) {
      const drawn = drawFor(ten, date, id)!;
      counts.set(drawn, (counts.get(drawn) ?? 0) + 1);
      date = addDays(date, 1);
    }
    for (const n of counts.values()) {
      expect(n).toBeGreaterThan(220);
      expect(n).toBeLessThan(380);
    }
  });

  it('adding an item changes today’s draw only when the new item wins it', () => {
    let changed = 0;
    let date = '2026-01-01';
    for (let i = 0; i < 400; i++) {
      const before = drawFor(ten, date, id)!;
      const after = drawFor([...ten, 'new'], date, id)!;
      if (after !== before) changed++;
      date = addDays(date, 1);
    }
    // About one day in eleven, not every day as a reshuffled deck would.
    expect(changed).toBeLessThan(100);
  });

  it('alternates between two, and holds the no-repeat rule for three', () => {
    for (const items of [
      ['a', 'b'],
      ['a', 'b', 'c'],
    ]) {
      let previous: string | null = null;
      let date = '2026-01-01';
      for (let i = 0; i < 200; i++) {
        const drawn = drawFor(items, date, id)!;
        expect(drawn).not.toBe(previous);
        previous = drawn;
        date = addDays(date, 1);
      }
    }
  });

  it('salts the two collections apart', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    let same = 0;
    let date = '2026-01-01';
    for (let i = 0; i < 200; i++) {
      if (drawFor(ids, date, id, 'verse') === drawFor(ids, date, id, 'quote')) same++;
      date = addDays(date, 1);
    }
    expect(same).toBeLessThan(80);
  });

  it('hashes to an unsigned 32-bit integer, far apart for neighbouring days', () => {
    const a = hash('verse|2026-12-10|x');
    const b = hash('verse|2026-12-11|x');
    expect(Number.isInteger(a) && a >= 0 && a <= 0xffffffff).toBe(true);
    expect(a).not.toBe(b);
  });
});
