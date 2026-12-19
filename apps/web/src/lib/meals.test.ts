import { mealPlanFrontmatterSchema, type Version } from '@the-keep/shared';
import { lastPlanned, neighbours, openWeeks, sameDish, type Week, withDish } from '@/lib/meals';
import { ids, version1 } from '@/test/fixtures';

const CHILI = ids.doc;
const SOUP = '5b2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b';

function week(id: string, weekOf: string, plan: Record<string, unknown> = {}): Week {
  const parsed = mealPlanFrontmatterSchema.parse({ weekOf, ...plan });
  return { id, weekOf, plan: parsed, version: version1 as Version };
}

const nights = (...planned: Array<[number, unknown[]]>) =>
  Array.from({ length: 7 }, (_, i) => ({
    dishes: planned.find(([night]) => night === i)?.[1] ?? [],
  }));

describe('weeks of meals', () => {
  // Latest first, as useWeeks returns them.
  const weeks = [
    week('c', '2026-12-20', { dinners: nights([0, [{ text: 'Chili', recipe: CHILI }]]) }),
    week('b', '2026-12-13', {
      dinners: nights(
        [2, [{ text: 'Chili', recipe: CHILI }]],
        [5, [{ text: 'Soup', recipe: SOUP }]],
      ),
      breakfast: [{ text: 'Soup for breakfast', recipe: SOUP }],
    }),
    week('a', '2026-12-06', { dinners: nights([6, [{ text: 'Soup', recipe: SOUP }, 'bread']]) }),
  ];

  it('knows when a recipe was last on the table, leaving out the week being edited', () => {
    expect(lastPlanned(weeks)).toEqual(
      new Map([
        [CHILI, '2026-12-20'],
        [SOUP, '2026-12-18'],
      ]),
    );
    expect(lastPlanned(weeks, 'c').get(CHILI)).toBe('2026-12-15');
    expect(lastPlanned(weeks, 'b').get(SOUP)).toBe('2026-12-12');
    expect(lastPlanned([]).size).toBe(0);
  });

  it('finds the weeks either side of one, and the weeks that have not ended', () => {
    expect(neighbours(weeks, weeks[1]!)).toEqual({ before: weeks[2], after: weeks[0] });
    expect(neighbours(weeks, weeks[0]!)).toEqual({ before: weeks[1], after: undefined });
    expect(neighbours(weeks, weeks[2]!)).toEqual({ before: undefined, after: weeks[1] });
    // Saturday the 19th: last week ends today, next week is ahead, soonest first.
    expect(openWeeks(weeks, '2026-12-19').map((w) => w.id)).toEqual(['b', 'c']);
    expect(openWeeks(weeks, '2026-12-27')).toEqual([]);
  });

  it('adds a dish to one night, once', () => {
    const plan = weeks[0]!.plan;
    const soup = { text: 'Soup', recipe: SOUP };
    const added = withDish(plan, 3, soup);
    expect(added.dinners[3]!.dishes).toEqual([soup]);
    expect(added.dinners[0]).toBe(plan.dinners[0]);
    expect(withDish(added, 3, { text: 'Soup, renamed', recipe: SOUP }).dinners[3]!.dishes).toEqual([
      soup,
    ]);
    expect(sameDish({ text: 'Rice' }, { text: 'rice' })).toBe(true);
    expect(sameDish({ text: 'Chili' }, { text: 'Chili', recipe: CHILI })).toBe(false);
  });
});
