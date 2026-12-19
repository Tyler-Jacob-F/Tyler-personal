import {
  LIST_DOCUMENTS_MAX,
  type RecipeFrontmatter,
  recipeFrontmatterSchema,
} from '@the-keep/shared';
import { useMemo } from 'react';
import { useDocuments } from '@/api/documents';
import { frontmatterOf, titleOf } from '@/lib/frontmatter';

/**
 * What more than one place wants to know of a recipe: the Recipes screens, and the meal
 * planner, which lists recipes to pick from and copies their ingredient lines.
 */
export const recipeOf = frontmatterOf(recipeFrontmatterSchema);

/** "40 min", "2 h", "2 h 30 min", in tabular figures where it is shown. */
export function minutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** A recipe as the planner looks one up: its title today and its current version's facts. */
export interface KnownRecipe {
  title: string;
  recipe: RecipeFrontmatter | null;
}

/** Every recipe by document id: the planner reads times and ingredient lines from here. */
export function useRecipes() {
  const query = useDocuments('recipe', LIST_DOCUMENTS_MAX);
  const byId = useMemo(
    () =>
      new Map<string, KnownRecipe>(
        (query.data?.items ?? []).map(({ document, version }) => [
          document.id,
          { title: titleOf(version.frontmatter), recipe: recipeOf(version.frontmatter) },
        ]),
      ),
    [query.data],
  );
  return { query, byId };
}
