import {
  type Dish,
  type GroceryItem,
  MEALPLAN_NIGHTS,
  type MealPlanFrontmatter,
} from '@the-keep/shared';
import { z } from 'zod';

/**
 * The form's view of the shared mealplan schema: a note is text that may be blank, the
 * staples are a box with one to a line, and the grocery list is not here at all; it has
 * its own screen and rides along untouched when the week is saved.
 */
const dish = z.object({
  text: z.string().trim().min(1).max(120),
  recipe: z.uuid().optional(),
});

const stapleLines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

export const mealFormSchema = z.object({
  weekOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'The day the week starts.'),
  dinners: z
    .array(
      z.object({
        dishes: z.array(dish).max(6, 'At most six dishes a night.'),
        note: z.string().trim().max(200, 'At most 200 characters.'),
      }),
    )
    .length(MEALPLAN_NIGHTS),
  breakfast: z.array(dish).max(12, 'At most twelve.'),
  lunch: z.array(dish).max(12, 'At most twelve.'),
  staples: z
    .string()
    .refine((text) => stapleLines(text).length <= 60, 'At most sixty staples.')
    .refine(
      (text) => stapleLines(text).every((line) => line.length <= 200),
      'A staple is one short line.',
    ),
  summary: z.string().trim().max(500, 'At most 500 characters.'),
});
export type MealFormInput = z.input<typeof mealFormSchema>;
export type MealFormOutput = z.output<typeof mealFormSchema>;

/** The fields that hold a list of dishes. */
export type DishListName = `dinners.${number}.dishes` | 'breakfast' | 'lunch';

/** What a new week inherits from the one before it. */
export type Carried = Pick<MealPlanFrontmatter, 'breakfast' | 'lunch' | 'staples'>;

export function newMeal(weekOf: string, carried?: Carried): MealFormInput {
  return {
    weekOf,
    dinners: Array.from({ length: MEALPLAN_NIGHTS }, () => ({ dishes: [], note: '' })),
    breakfast: carried?.breakfast ?? [],
    lunch: carried?.lunch ?? [],
    staples: (carried?.staples ?? []).join('\n'),
    summary: '',
  };
}

export function mealValues(plan: MealPlanFrontmatter): MealFormInput {
  return {
    weekOf: plan.weekOf,
    dinners: plan.dinners.map((night) => ({ dishes: night.dishes, note: night.note ?? '' })),
    breakfast: plan.breakfast,
    lunch: plan.lunch,
    staples: plan.staples.join('\n'),
    summary: '',
  };
}

/** The frontmatter the API takes. The title is left to default from the date. */
export function mealFrontmatter(
  values: Omit<MealFormOutput, 'summary'>,
  groceries: GroceryItem[],
): Record<string, unknown> {
  return {
    weekOf: values.weekOf,
    dinners: values.dinners.map((night) => ({
      dishes: night.dishes,
      ...(night.note ? { note: night.note } : {}),
    })),
    breakfast: values.breakfast,
    lunch: values.lunch,
    staples: stapleLines(values.staples),
    groceries,
  };
}

/** What a list of dishes says in one line: "Cookoff chili, cornbread". */
export const dishLine = (dishes: Dish[]) => dishes.map((d) => d.text).join(', ');
