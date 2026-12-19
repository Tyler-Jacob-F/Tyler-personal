import {
  type Dish,
  facetTag,
  flagTag,
  recipeFacetNames,
  recipeTagsOf,
  tagLabel,
  valueLabel,
} from '@the-keep/shared';
import { useId, useState } from 'react';
import { useSearch } from '@/api/documents';
import { Loading, QueryError } from '@/components/QueryState';
import { Chip } from '@/components/ui/chip';
import { Input } from '@/components/ui/input';
import { focusRing } from '@/components/ui/styles';
import { shortDay } from '@/lib/dates';
import { titleOf } from '@/lib/frontmatter';
import { minutes, recipeOf } from '@/lib/recipes';
import { useDebounced } from '@/lib/use-debounced';
import { cn } from '@/lib/utils';

/** The filters worth one tap when choosing a dinner; the Recipes screen has the rest. */
const QUICK = [
  facetTag('effort', 'weeknight'),
  flagTag('kid-approved'),
  facetTag('course', 'main'),
  facetTag('course', 'side'),
];

/** How many recipes the picker shows at once; typing narrows them. */
const SHOWN = 6;

/**
 * Choose what goes on the table: type to search the recipes, tap one to add it, or add
 * the words themselves for anything that is not a recipe (leftovers, a night out, rice).
 * Each recipe says when it was last planned, so the week does not repeat the last one by
 * accident.
 */
export function DishPicker({
  label,
  taken,
  lastPlanned,
  onPick,
}: {
  /** "Wednesday", "breakfast". */
  label: string;
  /** What the slot already holds, left out of the results. */
  taken: Dish[];
  lastPlanned: Map<string, string>;
  onPick(dish: Dish): void;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const q = useDebounced(text.trim(), 250);
  const results = useSearch({ type: 'recipe', q, tags });
  const words = text.trim();

  const toggle = (tag: string) => {
    const facet = tag.split(':')[0]!;
    const without = tags.filter(
      (t) => t !== tag && (facet === 'flag' || !t.startsWith(`${facet}:`)),
    );
    setTags(tags.includes(tag) ? without : [...without, tag]);
  };
  const pick = (dish: Dish) => {
    onPick(dish);
    setText('');
  };

  const items = (results.data?.items ?? [])
    .filter(({ document }) => !taken.some((dish) => dish.recipe === document.id))
    .slice(0, SHOWN);

  return (
    <div className="grid gap-3">
      <div className="grid gap-2">
        <label htmlFor={id} className="text-[13px] text-muted">
          Add to {label}
        </label>
        <Input
          id={id}
          type="search"
          autoFocus
          autoComplete="off"
          placeholder="A recipe, or anything else"
          enterKeyHint="done"
          className="bg-bg"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            // Enter would save the whole week; here it adds the words.
            event.preventDefault();
            if (words) pick({ text: words.slice(0, 120) });
          }}
        />
      </div>
      <ul className="flex flex-wrap gap-2" aria-label="Filters">
        {QUICK.map((tag) => (
          <li key={tag}>
            <Chip selected={tags.includes(tag)} onClick={() => toggle(tag)}>
              {tagLabel(tag)}
            </Chip>
          </li>
        ))}
      </ul>

      <QueryError queries={[results]} />
      {results.isPending && <Loading />}
      {(items.length > 0 || words) && (
        <ul className="divide-y divide-border border-y border-border" aria-label="Recipes">
          {items.map(({ document, version }) => {
            const r = recipeOf(version.frontmatter);
            const title = titleOf(version.frontmatter);
            const { facets } = recipeTagsOf(document.tags);
            const last = lastPlanned.get(document.id);
            const line = [
              ...recipeFacetNames.filter((f) => facets[f]).map((f) => valueLabel(facets[f]!)),
              ...(last ? [`last planned ${shortDay(last)}`] : []),
            ];
            return (
              <li key={document.id}>
                <button
                  type="button"
                  className={cn(
                    'flex min-h-11 w-full items-baseline gap-4 px-2 py-2.5 text-left hover:bg-surface-raised',
                    focusRing,
                  )}
                  onClick={() => pick({ text: title.slice(0, 120), recipe: document.id })}
                >
                  <span className="min-w-0 grow">
                    <span className="block font-serif text-[17px] leading-snug text-text-strong">
                      {title}
                    </span>
                    {line.length > 0 && (
                      <span className="mt-0.5 block text-[13px] text-muted">
                        {line.join(' · ')}
                      </span>
                    )}
                  </span>
                  {r?.totalMinutes !== undefined && (
                    <span className="shrink-0 text-sm text-muted tabular-nums">
                      {minutes(r.totalMinutes)}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
          {words && (
            <li>
              <button
                type="button"
                className={cn(
                  'grid min-h-11 w-full gap-0.5 px-2 py-2.5 text-left hover:bg-surface-raised',
                  focusRing,
                )}
                onClick={() => pick({ text: words.slice(0, 120) })}
              >
                <span className="text-[15px] italic">Add “{words}” as plain words</span>
                <span className="text-[13px] text-muted">
                  For leftovers, a night out, or anything that is not a recipe. Enter does the same.
                </span>
              </button>
            </li>
          )}
        </ul>
      )}
      {results.data && items.length === 0 && !words && (
        <p className="text-sm text-muted">
          {tags.length > 0
            ? 'No recipe carries those.'
            : 'No recipes yet. Type what is for dinner.'}
        </p>
      )}
    </div>
  );
}
