import { z } from 'zod';
import { frontmatterBaseSchema } from './base.js';
import { type IngredientGroup, ingredientLines } from './recipe.js';

/** A plan is seven nights from its `weekOf`, whatever weekday that is. */
export const MEALPLAN_NIGHTS = 7;

/**
 * The weekday a first plan starts on when nothing says otherwise: 0 is Sunday, 6 Saturday.
 * It is only a default for the editor's date field. Nothing stored assumes it: a plan
 * starts on whatever date its `weekOf` names, and each new week follows the last one, so
 * moving the shopping day is choosing a different date once (docs/phases/05-meals.md).
 */
export const DEFAULT_WEEK_START = 0;

/**
 * One thing on the table: a recipe from The Keep, or plain words ("Leftovers", "rice",
 * "Out"). `text` is what the page and the printed sheet show; for a recipe it is the
 * recipe's title as it stood when it was planned, kept so an old week still reads right
 * after the recipe is renamed or deleted. A writer who only has the words may send a bare
 * string.
 */
export const dishSchema = z.preprocess(
  (value) => (typeof value === 'string' ? { text: value } : value),
  z.object({
    text: z.string().trim().min(1).max(120),
    /** The recipe document's id, when the dish is one. */
    recipe: z.uuid().optional(),
  }),
);
export type Dish = z.infer<typeof dishSchema>;

/** One night's dinner: a main and whatever goes with it, and a line for the fridge. */
export const nightSchema = z.object({
  dishes: z.array(dishSchema).max(6).default([]),
  /** "Busy evening: in the oven by 5:15." */
  note: z.string().trim().min(1).max(200).optional(),
});
export type Night = z.infer<typeof nightSchema>;

/** The group a staple's line is listed under. */
export const STAPLES_GROUP = 'Staples';

/**
 * One line of the grocery list. The list is a snapshot, not a view: building it copies
 * the planned recipes' ingredient lines as they are written (amounts stay in the text;
 * nothing is parsed or summed), then the staples, and it is saved with the plan. `group`
 * is the heading the line sits under: the recipe's title, "Staples", or left out for an
 * extra typed by hand; an agent consolidating the list may regroup it any way that reads
 * well. `recipe` says which recipe a line came from. `have` is struck once, walking the
 * kitchen with the list: there is no pantry to keep.
 */
export const groceryItemSchema = z.object({
  text: z.string().trim().min(1).max(200),
  group: z.string().trim().min(1).max(120).optional(),
  recipe: z.uuid().optional(),
  have: z.boolean().default(false),
});
export type GroceryItem = z.infer<typeof groceryItemSchema>;

const emptyWeek = (): Night[] => Array.from({ length: MEALPLAN_NIGHTS }, () => ({ dishes: [] }));

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "Week of 20 December 2026": the title no one has to type. */
export function mealPlanTitle(weekOf: string): string {
  const [year, month, day] = weekOf.split('-').map(Number);
  return `Week of ${day} ${MONTHS[(month ?? 1) - 1]} ${year}`;
}

/**
 * A week of meals (docs/phases/05-meals.md): one document per week, in the `me` ring.
 * `weekOf` is the first day, a plain calendar date; `dinners` is exactly seven nights in
 * order from it, so the weekday of each is derived and never stored. `breakfast` and
 * `lunch` are short lists of what is on offer that week, not a grid of days; they and
 * `staples` (what is bought every week) are copied forward when the next week is made.
 * `groceries` is the snapshot list. The title defaults from the date. The body is unused.
 */
export const mealPlanFrontmatterSchema = frontmatterBaseSchema
  .partial({ title: true })
  .extend({
    weekOf: z.iso.date(),
    dinners: z.array(nightSchema).length(MEALPLAN_NIGHTS).default(emptyWeek),
    breakfast: z.array(dishSchema).max(12).default([]),
    lunch: z.array(dishSchema).max(12).default([]),
    staples: z.array(z.string().trim().min(1).max(200)).max(60).default([]),
    groceries: z.array(groceryItemSchema).max(300).default([]),
  })
  .transform((plan) => ({ ...plan, title: plan.title ?? mealPlanTitle(plan.weekOf) }));
export type MealPlanFrontmatter = z.infer<typeof mealPlanFrontmatterSchema>;
export type MealPlanInput = z.input<typeof mealPlanFrontmatterSchema>;

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The seven calendar dates a plan covers, in order. */
export function planDates(weekOf: string): string[] {
  return Array.from({ length: MEALPLAN_NIGHTS }, (_, i) => addDays(weekOf, i));
}

/** The last date a plan covers. */
export const planEnd = (weekOf: string) => addDays(weekOf, MEALPLAN_NIGHTS - 1);

/**
 * The plan to open on: the one whose seven days hold today (the newer when two overlap,
 * as they do the week the start day moves), else the nearest one still ahead, so Sunday's
 * week shows on the Saturday it is planned. Null when every plan is in the past.
 */
export function currentPlan<T extends { weekOf: string }>(items: T[], today: string): T | null {
  const covering = items.filter((p) => p.weekOf <= today && today <= planEnd(p.weekOf));
  if (covering.length > 0) return covering.reduce((a, b) => (b.weekOf > a.weekOf ? b : a));
  const ahead = items.filter((p) => p.weekOf > today);
  if (ahead.length > 0) return ahead.reduce((a, b) => (b.weekOf < a.weekOf ? b : a));
  return null;
}

/**
 * Where a new week starts: seven days after the latest plan, stepped on by whole weeks if
 * that has already gone by, so the rhythm survives a skipped week. With no plan yet it is
 * the next `startWeekday` on or after today.
 */
export function nextWeekOf(
  weekOfs: string[],
  today: string,
  startWeekday: number = DEFAULT_WEEK_START,
): string {
  if (weekOfs.length === 0) {
    const ahead = (startWeekday - new Date(`${today}T00:00:00.000Z`).getUTCDay() + 7) % 7;
    return addDays(today, ahead);
  }
  let next = addDays(
    weekOfs.reduce((a, b) => (b > a ? b : a)),
    MEALPLAN_NIGHTS,
  );
  while (planEnd(next) < today) next = addDays(next, MEALPLAN_NIGHTS);
  return next;
}

/** Every dish of a plan that is a recipe, dinners first in night order, each recipe once. */
export function plannedRecipes(
  plan: Pick<MealPlanFrontmatter, 'dinners' | 'breakfast' | 'lunch'>,
): Array<Dish & { recipe: string }> {
  const seen = new Set<string>();
  const dishes = [
    ...plan.dinners.flatMap((night) => night.dishes),
    ...plan.breakfast,
    ...plan.lunch,
  ];
  return dishes.flatMap((dish) => {
    if (!dish.recipe || seen.has(dish.recipe)) return [];
    seen.add(dish.recipe);
    return [{ ...dish, recipe: dish.recipe }];
  });
}

/** What a builder needs to know of a recipe: its title today and its ingredient groups. */
export interface RecipeLines {
  title: string;
  ingredients: IngredientGroup[];
}

const isExtra = (item: GroceryItem) => item.recipe === undefined && item.group !== STAPLES_GROUP;
const strikeKey = (item: Pick<GroceryItem, 'text' | 'group' | 'recipe'>) =>
  `${item.recipe ?? item.group ?? ''}\n${item.text}`;

/**
 * Build the grocery list from a plan: each planned recipe's ingredient lines under its
 * title, then the staples, then whatever was added by hand, which a rebuild never drops.
 * A line already struck as on hand stays struck when the same line comes round again. A
 * recipe the lookup no longer has (deleted since it was planned) contributes nothing.
 */
export function buildGroceries(
  plan: Pick<MealPlanFrontmatter, 'dinners' | 'breakfast' | 'lunch' | 'staples' | 'groceries'>,
  recipe: (id: string) => RecipeLines | undefined,
): GroceryItem[] {
  const struck = new Set(plan.groceries.filter((item) => item.have).map(strikeKey));
  const fresh: Array<Omit<GroceryItem, 'have'>> = [
    ...plannedRecipes(plan).flatMap((dish) => {
      const found = recipe(dish.recipe);
      if (!found) return [];
      return ingredientLines(found.ingredients).map((text) => ({
        text,
        group: found.title,
        recipe: dish.recipe,
      }));
    }),
    ...plan.staples.map((text) => ({ text, group: STAPLES_GROUP })),
  ];
  return [
    ...fresh.map((item) => ({ ...item, have: struck.has(strikeKey(item)) })),
    ...plan.groceries.filter(isExtra),
  ];
}

/** "14 to buy · 9 on hand". */
export function groceryCounts(items: GroceryItem[]): { toBuy: number; onHand: number } {
  const onHand = items.filter((item) => item.have).length;
  return { toBuy: items.length - onHand, onHand };
}
