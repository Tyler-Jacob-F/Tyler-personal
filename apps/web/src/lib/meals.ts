import {
  currentPlan,
  type Dish,
  type DocumentWithVersion,
  type MealPlanFrontmatter,
  mealPlanFrontmatterSchema,
  planDates,
  planEnd,
  type Version,
} from '@the-keep/shared';
import { useDocuments } from '@/api/documents';
import { frontmatterOf } from '@/lib/frontmatter';

/**
 * The meal planner's shared ground (docs/phases/05-meals.md): where its screens live and
 * the weeks themselves, read once here by the planner's own screens and by the recipe
 * page's "Add to a week".
 */
export const MEALS = '/meals';
/** A week's read view; `mealPath('new')` is where one is made. */
export const mealPath = (id?: string) => (id ? `${MEALS}/${id}` : MEALS);
export const mealEditPath = (id: string) => `${MEALS}/${id}/edit`;
export const groceriesPath = (id: string) => `${MEALS}/${id}/groceries`;

const planOf = frontmatterOf(mealPlanFrontmatterSchema);

/** One planned week: its document id, its first day, the plan and the version that holds it. */
export interface Week {
  id: string;
  weekOf: string;
  plan: MealPlanFrontmatter;
  version: Version;
}

export function weekOfDocument({ document, version }: DocumentWithVersion): Week | null {
  const plan = planOf(version.frontmatter);
  return plan ? { id: document.id, weekOf: plan.weekOf, plan, version } : null;
}

/** Two years of weeks: enough for "last planned" to mean something, well under the list cap. */
const WEEKS = 104;

/** Every planned week, latest first. `enabled` false waits: a closed menu asks for nothing. */
export function useWeeks(enabled = true) {
  const query = useDocuments('mealplan', WEEKS, enabled);
  const weeks = (query.data?.items ?? [])
    .flatMap((item) => weekOfDocument(item) ?? [])
    .sort((a, b) => (a.weekOf < b.weekOf ? 1 : -1));
  return { query, weeks };
}

/** The week to open on, and the weeks either side of any week. */
export const thisWeek = (weeks: Week[], today: string) => currentPlan(weeks, today);

export function neighbours(weeks: Week[], week: Week): { before?: Week; after?: Week } {
  const at = weeks.findIndex((w) => w.id === week.id);
  // Latest first: the week after is the one before it in the list.
  return { before: weeks[at + 1], after: at > 0 ? weeks[at - 1] : undefined };
}

/** The weeks a dish can still be added to: any that has not ended, soonest first. */
export function openWeeks(weeks: Week[], today: string): Week[] {
  return weeks.filter((week) => planEnd(week.weekOf) >= today).reverse();
}

/**
 * When each recipe was last on the table: the latest night it was planned for, by recipe
 * id, leaving out one week (the one being edited, which would otherwise answer "this
 * week" for everything already on it). Breakfasts and lunches count from their week's
 * first day.
 */
export function lastPlanned(weeks: Week[], except?: string): Map<string, string> {
  const last = new Map<string, string>();
  const note = (dish: Dish, date: string) => {
    if (dish.recipe && date > (last.get(dish.recipe) ?? '')) last.set(dish.recipe, date);
  };
  for (const week of weeks) {
    if (week.id === except) continue;
    const dates = planDates(week.weekOf);
    week.plan.dinners.forEach((night, i) => night.dishes.forEach((dish) => note(dish, dates[i]!)));
    for (const dish of [...week.plan.breakfast, ...week.plan.lunch]) note(dish, week.weekOf);
  }
  return last;
}

/** A plan with one more dish on one of its nights; the same dish twice on a night is once. */
export function withDish(
  plan: MealPlanFrontmatter,
  night: number,
  dish: Dish,
): MealPlanFrontmatter {
  return {
    ...plan,
    dinners: plan.dinners.map((n, i) =>
      i !== night || n.dishes.some((d) => sameDish(d, dish))
        ? n
        : { ...n, dishes: [...n.dishes, dish] },
    ),
  };
}

export const sameDish = (a: Dish, b: Dish) =>
  a.recipe !== undefined || b.recipe !== undefined
    ? a.recipe === b.recipe
    : a.text.toLowerCase() === b.text.toLowerCase();
