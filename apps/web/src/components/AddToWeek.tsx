import { planDates, planEnd } from '@the-keep/shared';
import { Fragment, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useAppendVersion } from '@/api/documents';
import { useDismiss } from '@/components/nav-hooks';
import { Button } from '@/components/ui/button';
import { focusRing } from '@/components/ui/styles';
import { dayNumber, dayRange, todayIso, weekdayName, weekdayShort } from '@/lib/dates';
import { mealPath, openWeeks, useWeeks, type Week, withDish } from '@/lib/meals';
import { cn } from '@/lib/utils';

const row = cn(
  'flex min-h-11 w-full items-baseline gap-3 rounded-md px-3 py-2 text-left text-[15px] hover:bg-surface',
  focusRing,
);

/** A menu shows this week and the next; a recipe is rarely planned further out than that. */
const WEEKS_SHOWN = 2;

/**
 * From a recipe to the table (docs/phases/05-meals.md): pick a night of a week that has
 * not ended and the recipe joins that night's dinner, saved as a version of the week.
 * With no week to add to, the menu leads to planning one.
 */
export function AddToWeek({ recipeId, title }: { recipeId: string; title: string }) {
  const [open, setOpen] = useState(false);
  // The weeks are fetched when the menu first opens, not with every recipe.
  const { query, weeks } = useWeeks(open);
  const append = useAppendVersion();
  const [status, setStatus] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  useDismiss(root, open, () => setOpen(false));
  const today = todayIso();
  const choices = openWeeks(weeks, today).slice(0, WEEKS_SHOWN);

  const add = async (week: Week, night: number, date: string) => {
    setOpen(false);
    const day = weekdayName(date);
    try {
      await append.mutateAsync({
        id: week.id,
        body: {
          frontmatter: withDish(week.plan, night, { text: title.slice(0, 120), recipe: recipeId }),
          body: week.version.body,
          summary: `added ${title} to ${day}`.slice(0, 500),
        },
      });
      setStatus(`Added to ${day}`);
    } catch {
      setStatus('It could not be added.');
    }
  };

  return (
    <div ref={root} className="relative flex items-center gap-2 print:hidden">
      {/* Present only once there is something to say: Share's own status line sits beside it. */}
      {status && (
        <span role="status" className="text-sm text-muted">
          {status}
        </span>
      )}
      <Button
        type="button"
        size="sm"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        disabled={append.isPending}
        onClick={() => setOpen((v) => !v)}
      >
        Add to a week
      </Button>
      {open && (
        <div
          id={id}
          role="menu"
          aria-label="Add to a week"
          className="absolute top-full right-0 z-20 mt-1 max-h-[70vh] w-72 overflow-y-auto rounded-lg border border-border bg-surface-raised p-1 shadow-lg"
        >
          {query.isPending && <p className="px-3 py-2 text-sm text-muted">Loading…</p>}
          {query.isError && <p className="px-3 py-2 text-sm text-wrong">The weeks did not load.</p>}
          {query.isSuccess && choices.length === 0 && (
            <Link role="menuitem" to={mealPath('new')} className={row}>
              No week is planned. Plan one
            </Link>
          )}
          {choices.map((week) => (
            <Fragment key={week.id}>
              <p className="eyebrow px-3 pt-3 pb-1">
                {dayRange(week.weekOf, planEnd(week.weekOf))}
              </p>
              {planDates(week.weekOf).map((date, night) => {
                // A night already eaten is not offered.
                if (date < today) return null;
                const dishes = week.plan.dinners[night]?.dishes ?? [];
                return (
                  <button
                    key={date}
                    type="button"
                    role="menuitem"
                    className={row}
                    onClick={() => void add(week, night, date)}
                  >
                    <span className="w-14 shrink-0 text-sm text-muted">
                      <span className="font-semibold text-text">{weekdayShort(date)}</span>{' '}
                      {dayNumber(date)}
                    </span>
                    <span className="min-w-0 truncate text-[13px] text-muted">
                      {dishes.map((d) => d.text).join(', ')}
                    </span>
                  </button>
                );
              })}
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
