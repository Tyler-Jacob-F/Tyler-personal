import { addDays } from '@/lib/dates';

/**
 * The day's draw (docs/DESIGN-VALUES.md "The morning page"): one item from a collection,
 * chosen by the calendar date and nothing else. No agent, no stored state, no request:
 * the same date and the same collection give the same answer on every device, all day.
 *
 * Each item is scored by a hash of the date and its own id, and the lowest score wins. So
 * every day is an independent, even draw, and a change to the collection disturbs today
 * as little as it can: adding an item changes today's draw only when the new item itself
 * wins it, and deleting one only when it was today's. (A shuffled deck would reshuffle
 * the whole run every time a quote was added, which is often while the page is open.)
 *
 * The one correction to chance: the same item never comes up two days running. When the
 * day's winner is what yesterday showed, the runner-up stands in. What yesterday showed is
 * worked out the same way, walking back to the nearest day whose winner could not have
 * been bumped (usually today or yesterday), so every device agrees without storing a thing.
 * Two items simply alternate.
 */
export function drawFor<T>(
  items: T[],
  date: string,
  idOf: (item: T) => string,
  salt = '',
): T | null {
  if (items.length === 0) return null;
  if (items.length === 1) return items[0]!;
  if (items.length === 2) {
    const pair = [...items].sort((a, b) => idOf(a).localeCompare(idOf(b)));
    return pair[Math.abs(dayNumber(date)) % 2]!;
  }
  const top = (back: number) => ranked(items, addDays(date, -back), idOf, salt);
  // Find the anchor: a day whose winner is neither of the two the day before could have shown.
  let back = 0;
  while (back < MAX_WALK) {
    const winner = idOf(top(back)[0]!);
    const before = top(back + 1);
    if (winner !== idOf(before[0]!) && winner !== idOf(before[1]!)) break;
    back++;
  }
  let shown = top(back)[0]!;
  for (let day = back - 1; day >= 0; day--) {
    const [first, second] = top(day);
    shown = idOf(first!) === idOf(shown) ? second! : first!;
  }
  return shown;
}

/** Far more days than the walk ever takes: each step back ends it with odds of a third or better. */
const MAX_WALK = 60;

const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00.000Z`) / 86_400_000);

function ranked<T>(items: T[], date: string, idOf: (item: T) => string, salt: string): T[] {
  return items
    .map((item) => ({ item, id: idOf(item), score: hash(`${salt}|${date}|${idOf(item)}`) }))
    .sort((a, b) => a.score - b.score || a.id.localeCompare(b.id))
    .map((entry) => entry.item);
}

/** FNV-1a over the string, then murmur3's finalizer so near-identical keys land far apart. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
