import {
  type GroceryItem,
  type MealPlanFrontmatter,
  planDates,
  STAPLES_GROUP,
} from '@the-keep/shared';
import { weekdayName } from '@/lib/dates';

/** One heading of the grocery list and the lines under it, each with its place in the list. */
export interface GroceryGroup {
  key: string;
  title: string;
  /** "Sunday, Tuesday" for a recipe, "Every week" for the staples. */
  sub: string;
  lines: Array<{ item: GroceryItem; index: number }>;
}

/**
 * The list under its headings, in the order they first appear, with what was added by
 * hand last. A recipe's heading says which nights it is for.
 */
export function groceryGroups(
  items: GroceryItem[],
  plan: Pick<MealPlanFrontmatter, 'weekOf' | 'dinners'>,
): GroceryGroup[] {
  const dates = planDates(plan.weekOf);
  const nightsOf = (recipe: string) =>
    plan.dinners
      .flatMap((night, i) => (night.dishes.some((d) => d.recipe === recipe) ? [dates[i]!] : []))
      .map(weekdayName)
      .join(', ');
  const groups = new Map<string, GroceryGroup>();
  items.forEach((item, index) => {
    const key = item.group ?? '';
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        title: item.group ?? 'Extras',
        sub: item.recipe ? nightsOf(item.recipe) : key === STAPLES_GROUP ? 'Every week' : '',
        lines: [],
      };
      groups.set(key, group);
    }
    group.lines.push({ item, index });
  });
  const all = [...groups.values()];
  return [...all.filter((g) => g.key !== ''), ...all.filter((g) => g.key === '')];
}

/** A line that was typed by hand: it came from no recipe and is not a staple. */
export const isExtra = (item: GroceryItem) =>
  item.recipe === undefined && item.group !== STAPLES_GROUP;
