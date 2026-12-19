import {
  buildGroceries,
  type GroceryItem,
  groceryCounts,
  groceryItemSchema,
  planEnd,
  plannedRecipes,
} from '@the-keep/shared';
import { type FormEvent, useEffect, useId, useState } from 'react';
import { Link, useParams } from 'react-router';
import { z } from 'zod';
import { useCreateVersion, useDocument } from '@/api/documents';
import { Alert } from '@/components/Alert';
import { Loading, QueryError } from '@/components/QueryState';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Input } from '@/components/ui/input';
import { focusRing } from '@/components/ui/styles';
import { dayRange, shortDay } from '@/lib/dates';
import { mealPath, type Week, weekOfDocument } from '@/lib/meals';
import { type KnownRecipe, useRecipes } from '@/lib/recipes';
import { cn } from '@/lib/utils';
import { groceryGroups, isExtra } from '@/routes/meals/groceries';

/**
 * Ticks and extras not yet saved live on the device, under the version they were made
 * against: a phone in the store keeps its place through a reload, and a list saved from
 * somewhere else starts clean.
 */
const draftKey = (week: Week) => `keep:groceries:${week.id}:${week.version.id}`;
const draftSchema = z.array(groceryItemSchema);

function readDraft(key: string): GroceryItem[] | null {
  try {
    const stored = window.localStorage.getItem(key);
    const parsed = stored ? draftSchema.safeParse(JSON.parse(stored)) : null;
    return parsed?.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function writeDraft(key: string, items: GroceryItem[] | null) {
  try {
    if (items) window.localStorage.setItem(key, JSON.stringify(items));
    else window.localStorage.removeItem(key);
  } catch {
    // A phone that refuses storage still has the list; it only forgets on reload.
  }
}

/**
 * The week's grocery list (docs/phases/05-meals.md): a snapshot built from the planned
 * recipes' ingredient lines and the staples, never a pantry. Walk the kitchen once and
 * strike what is already there; save that pass as one version. In the store the same
 * boxes tick what is in the cart, on this device, saved only if asked.
 */
export function GroceriesPage() {
  const { id = '' } = useParams();
  const document = useDocument(id);
  const recipes = useRecipes();

  if (document.isError) return <QueryError queries={[document]} />;
  if (document.isPending) return <Loading />;
  const week = weekOfDocument(document.data);
  if (!week) return <Alert tone="danger">This is not a week of meals.</Alert>;

  return (
    <GroceryList
      key={week.version.id}
      week={week}
      recipes={recipes.query.isSuccess ? recipes.byId : null}
    />
  );
}

function GroceryList({ week, recipes }: { week: Week; recipes: Map<string, KnownRecipe> | null }) {
  const { plan } = week;
  const key = draftKey(week);
  const save = useCreateVersion(week.id);
  const [items, setItems] = useState<GroceryItem[]>(() => readDraft(key) ?? plan.groceries);
  const [hideHave, setHideHave] = useState(false);
  const [extra, setExtra] = useState('');
  const extraId = useId();
  const dirty = JSON.stringify(items) !== JSON.stringify(plan.groceries);

  useEffect(() => writeDraft(key, dirty ? items : null), [key, dirty, items]);

  const store = async (next: GroceryItem[], summary: string) => {
    await save.mutateAsync({
      frontmatter: { ...plan, groceries: next },
      body: week.version.body,
      summary,
    });
    writeDraft(key, null);
  };

  const build = () => {
    if (!recipes) return;
    const next = buildGroceries({ ...plan, groceries: items }, (id) => {
      const known = recipes.get(id);
      return known?.recipe
        ? { title: known.title, ingredients: known.recipe.ingredients }
        : undefined;
    });
    setItems(next);
    void store(
      next,
      plan.groceries.length > 0 ? 'rebuilt the grocery list' : 'built the grocery list',
    );
  };

  const addExtra = (event: FormEvent) => {
    event.preventDefault();
    const text = extra.trim().slice(0, 200);
    if (!text) return;
    setItems([...items, { text, have: false }]);
    setExtra('');
  };

  const { toBuy, onHand } = groceryCounts(items);
  const groups = groceryGroups(items, plan);
  const sources = plannedRecipes(plan).length + plan.staples.length;

  return (
    <div className="mx-auto grid w-full max-w-[42rem] gap-6">
      <header>
        <p className="eyebrow">
          <Link to={mealPath(week.id)} className="hover:text-text print:hidden">
            Week of {shortDay(plan.weekOf)}
          </Link>
          <span className="hidden print:inline">{dayRange(plan.weekOf, planEnd(plan.weekOf))}</span>
        </p>
        <h1 className="mt-1 page-title">Groceries</h1>
        {items.length > 0 && (
          <p className="mt-2 text-sm text-muted tabular-nums">
            {toBuy} to buy · {onHand} on hand
          </p>
        )}
      </header>

      {save.error && <Alert tone="danger">{save.error.message}</Alert>}

      {items.length === 0 ? (
        <p className="reading text-muted italic">
          {sources > 0
            ? 'No list yet. Building it copies the ingredient lines of this week’s recipes and your staples; then strike what is already in the kitchen.'
            : 'Nothing to build from yet: the week has no recipes on it and no staples. Anything typed below still makes a list.'}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden">
          <Chip selected={hideHave} onClick={() => setHideHave(!hideHave)}>
            Hide on hand
          </Chip>
          <p className="text-[13px] text-muted">
            Strike what is already in the kitchen, once. There is no pantry to keep up.
          </p>
        </div>
      )}

      {groups.map((group) => {
        const lines = group.lines.filter(({ item }) => !(hideHave && item.have));
        if (lines.length === 0) return null;
        return (
          <section
            key={group.key}
            aria-label={group.title}
            className={cn(
              'print:break-inside-avoid',
              group.lines.every(({ item }) => item.have) && 'print:hidden',
            )}
          >
            <div className="border-b border-border pb-2">
              <h2 className="font-serif text-[18px] leading-snug text-text-strong">
                {group.title}
              </h2>
              {group.sub && <p className="text-[13px] text-muted">{group.sub}</p>}
            </div>
            <ul>
              {lines.map(({ item, index }) => (
                <li
                  key={index}
                  className={cn(
                    'flex items-center gap-1 border-b border-border',
                    item.have && 'print:hidden',
                  )}
                >
                  <label className="flex min-h-11 grow cursor-pointer items-center gap-3 py-2">
                    <input
                      type="checkbox"
                      className={cn('size-5 shrink-0 rounded-sm accent-accent', focusRing)}
                      checked={item.have}
                      onChange={() =>
                        setItems(
                          items.map((it, at) => (at === index ? { ...it, have: !it.have } : it)),
                        )
                      }
                    />
                    <span className={cn(item.have && 'text-muted line-through')}>{item.text}</span>
                  </label>
                  {isExtra(item) && (
                    <button
                      type="button"
                      aria-label={`Remove ${item.text}`}
                      className={cn(
                        'grid size-11 shrink-0 place-items-center rounded-sm text-muted hover:text-text print:hidden',
                        focusRing,
                      )}
                      onClick={() => setItems(items.filter((_, at) => at !== index))}
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <form className="grid gap-2 print:hidden" onSubmit={addExtra}>
        <label htmlFor={extraId} className="text-[13px] text-muted">
          Add an item
        </label>
        <div className="flex gap-2">
          <Input
            id={extraId}
            autoComplete="off"
            placeholder="Anything else"
            enterKeyHint="done"
            maxLength={200}
            value={extra}
            onChange={(event) => setExtra(event.target.value)}
          />
          <Button type="submit" disabled={!extra.trim()}>
            Add
          </Button>
        </div>
      </form>

      <div className="grid gap-3 border-t border-border pt-4 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          {items.length > 0 && (
            <Button
              type="button"
              variant="accent"
              disabled={!dirty || save.isPending}
              onClick={() => void store(items, 'struck what is on hand')}
            >
              Save the list
            </Button>
          )}
          <Button
            type="button"
            variant={items.length > 0 ? 'outline' : 'accent'}
            disabled={!recipes || save.isPending || sources === 0}
            onClick={build}
          >
            {items.length > 0 ? 'Rebuild from the week' : 'Build the list'}
          </Button>
          {items.length > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={() => window.print()}>
              Print
            </Button>
          )}
        </div>
        <p className="text-[13px] text-muted" role="status">
          {dirty
            ? 'Changes are kept on this device until the list is saved.'
            : items.length > 0
              ? 'Saved. Rebuilding keeps what is struck and what was added by hand.'
              : ''}
        </p>
      </div>
    </div>
  );
}
