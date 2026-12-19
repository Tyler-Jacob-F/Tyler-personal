import { groceryCounts, planDates, planEnd } from '@the-keep/shared';
import { Link, useParams } from 'react-router';
import { Loading, QueryError } from '@/components/QueryState';
import { Button } from '@/components/ui/button';
import { focusRing } from '@/components/ui/styles';
import {
  dayNumber,
  dayRange,
  shortDay,
  todayIso,
  versionLine,
  weekdayName,
  weekdayShort,
  yearOf,
} from '@/lib/dates';
import {
  groceriesPath,
  mealEditPath,
  mealPath,
  neighbours,
  thisWeek,
  useWeeks,
  type Week,
} from '@/lib/meals';
import { minutes, useRecipes } from '@/lib/recipes';
import { cn } from '@/lib/utils';
import { groceryGroups } from '@/routes/meals/groceries';
import { Dishes } from '@/routes/meals/parts';

const quiet = cn(
  'inline-flex h-11 items-center gap-1 rounded-md text-sm text-muted hover:text-text',
  focusRing,
);

/**
 * A week of meals, read (docs/phases/05-meals.md): the seven dinners down the page with
 * their notes, breakfast and lunch as short lists beside them, and the way to the grocery
 * list. `/meals` opens the week that holds today, or the next one planned. The screen is
 * also the sheet for the fridge: in print the controls go, the weekdays are spelled out,
 * breakfast and lunch sit side by side under the dinners, and what is left to buy follows
 * on its own page.
 */
export function MealsPage() {
  const { id } = useParams();
  const today = todayIso();
  const { query, weeks } = useWeeks();
  const recipes = useRecipes();

  if (query.isError) return <QueryError queries={[query]} />;
  if (query.isPending) return <Loading />;

  const week = id ? weeks.find((w) => w.id === id) : thisWeek(weeks, today);
  if (!week) return <NoWeek asked={Boolean(id)} last={weeks[0]} />;

  const { plan } = week;
  const dates = planDates(plan.weekOf);
  const end = planEnd(plan.weekOf);
  const { before, after } = neighbours(weeks, week);
  const { toBuy } = groceryCounts(plan.groceries);
  const eyebrow = plan.weekOf > today ? 'Coming up' : end < today ? 'Week of' : 'This week';
  const toPrint = groceryGroups(
    plan.groceries.filter((item) => !item.have),
    plan,
  );

  /** A night's time is its main's: the first recipe on it that knows how long it takes. */
  const timeOf = (night: Week['plan']['dinners'][number]) => {
    for (const dish of night.dishes) {
      const total = dish.recipe ? recipes.byId.get(dish.recipe)?.recipe?.totalMinutes : undefined;
      if (total !== undefined) return minutes(total);
    }
    return null;
  };

  return (
    <article className="mx-auto grid w-full max-w-[60rem] gap-8">
      <header className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 print:hidden">
          <nav aria-label="Weeks" className="flex items-center gap-4">
            {before && (
              <Link to={mealPath(before.id)} className={quiet}>
                <span aria-hidden="true">‹</span> {shortDay(before.weekOf)}
              </Link>
            )}
            {after ? (
              <Link to={mealPath(after.id)} className={quiet}>
                {shortDay(after.weekOf)} <span aria-hidden="true">›</span>
              </Link>
            ) : (
              <Link to={mealPath('new')} className={quiet}>
                Plan the next week <span aria-hidden="true">›</span>
              </Link>
            )}
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" onClick={() => window.print()}>
              Print
            </Button>
            <Button asChild size="sm">
              <Link to={groceriesPath(week.id)}>
                {plan.groceries.length > 0 ? `Groceries · ${toBuy} to buy` : 'Groceries'}
              </Link>
            </Button>
            <Button asChild size="sm" variant="accent">
              <Link to={mealEditPath(week.id)}>Edit week</Link>
            </Button>
          </div>
        </div>
        <div>
          <p className="eyebrow">
            <span className="print:hidden">{eyebrow}</span>
            {/* On the fridge it is this week, whenever it was printed. */}
            <span className="hidden print:inline">This week</span>
          </p>
          <h1 className="mt-1 page-title">
            {dayRange(plan.weekOf, end)}
            <span className="hidden print:inline"> {yearOf(end)}</span>
          </h1>
        </div>
      </header>

      <div className="flex flex-wrap items-start gap-x-14 gap-y-8 print:block">
        <section aria-labelledby="dinner-heading" className="min-w-0 grow-[999] basis-[28rem]">
          <h2 id="dinner-heading" className="eyebrow">
            Dinner
          </h2>
          <ol className="mt-3 divide-y divide-border border-y border-border">
            {plan.dinners.map((night, i) => {
              const date = dates[i]!;
              const time = timeOf(night);
              return (
                <li
                  key={date}
                  aria-label={weekdayName(date)}
                  className="flex items-baseline gap-5 py-4 print:break-inside-avoid"
                >
                  <p className="w-16 shrink-0 text-sm text-muted print:w-32">
                    <span className="font-semibold text-text print:hidden">
                      {weekdayShort(date)}
                    </span>
                    <span className="hidden font-semibold text-text print:inline">
                      {weekdayName(date)}
                    </span>{' '}
                    <span className="tabular-nums">{dayNumber(date)}</span>
                  </p>
                  <div className="min-w-0 grow">
                    {night.dishes.length > 0 ? (
                      <Dishes dishes={night.dishes} className="text-[20px] print:text-[22px]" />
                    ) : (
                      <p className="text-[15px] text-muted italic print:invisible">
                        Nothing planned
                      </p>
                    )}
                    {night.note && (
                      <p className="mt-1 text-sm text-muted italic print:text-[15px]">
                        {night.note}
                      </p>
                    )}
                  </div>
                  {time && <p className="shrink-0 text-sm text-muted tabular-nums">{time}</p>}
                </li>
              );
            })}
          </ol>
        </section>

        <div className="grid min-w-0 grow basis-56 gap-8 print:mt-8 print:grid-cols-2 print:gap-10">
          <Offered id="breakfast" title="Breakfast" dishes={plan.breakfast} />
          <Offered id="lunch" title="Lunch" dishes={plan.lunch} />
          <aside className="rounded-lg border border-border bg-surface px-5 py-4 print:hidden">
            <p className="font-semibold text-text-strong">Groceries</p>
            <p className="mt-1 text-sm text-muted">
              {plan.groceries.length > 0
                ? `${toBuy} to buy · ${plan.groceries.length - toBuy} on hand`
                : 'No list yet. It is built from these dinners and your staples.'}
            </p>
            <p className="mt-3 text-sm">
              <Link
                to={groceriesPath(week.id)}
                className={cn('rounded-sm text-accent hover:underline', focusRing)}
              >
                {plan.groceries.length > 0 ? 'Open the list' : 'Build the list'}
              </Link>
            </p>
          </aside>
        </div>
      </div>

      <p className="text-sm text-muted print:hidden">
        {versionLine(week.version)}
        {week.version.summary ? ` · ${week.version.summary}` : ''}
      </p>

      {toPrint.length > 0 && (
        <section
          aria-label="Groceries to buy"
          className="hidden print:block print:break-before-page"
        >
          <p className="eyebrow">Groceries</p>
          <h2 className="mt-1 page-title">
            {dayRange(plan.weekOf, end)} {yearOf(end)}
          </h2>
          <div className="mt-6 columns-2 gap-10">
            {toPrint.map((group) => (
              <div key={group.key} className="mb-6 break-inside-avoid">
                <h3 className="font-serif text-[17px] font-semibold text-text-strong">
                  {group.title}
                </h3>
                <ul className="mt-2 grid gap-1.5 text-[15px]">
                  {group.lines.map(({ item, index }) => (
                    <li key={index} className="flex items-baseline gap-2.5">
                      <span
                        aria-hidden="true"
                        className="size-3 shrink-0 translate-y-px rounded-sm border border-border-strong"
                      />
                      {item.text}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

/** Breakfast or lunch: what is on offer this week, a short list; nothing at all when it is empty. */
function Offered({
  id,
  title,
  dishes,
}: {
  id: string;
  title: string;
  dishes: Week['plan']['breakfast'];
}) {
  if (dishes.length === 0) return null;
  return (
    <section aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} className="eyebrow border-b border-border pb-2">
        {title}
      </h2>
      <ul className="mt-3 grid gap-1.5">
        {dishes.map((dish, i) => (
          <li key={i}>
            <Dishes dishes={[dish]} className="text-[17px]" />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** No week to show: none planned at all, none for now, or an id that names nothing. */
function NoWeek({ asked, last }: { asked: boolean; last?: Week }) {
  return (
    <div className="mx-auto grid w-full max-w-[42rem] gap-4">
      <h1 className="page-title">Meals</h1>
      <p className="reading text-muted italic">
        {asked
          ? 'That week is not here.'
          : last
            ? 'Nothing is planned for this week.'
            : 'No week planned yet. Seven dinners, a short list for breakfast and lunch, and a grocery list that asks nothing of the pantry.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="accent">
          <Link to={mealPath('new')}>Plan a week</Link>
        </Button>
        {asked ? (
          <Button asChild variant="ghost" size="sm">
            <Link to={mealPath()}>This week</Link>
          </Button>
        ) : (
          last && (
            <Button asChild variant="ghost" size="sm">
              <Link to={mealPath(last.id)}>The week of {shortDay(last.weekOf)}</Link>
            </Button>
          )
        )}
      </div>
    </div>
  );
}
