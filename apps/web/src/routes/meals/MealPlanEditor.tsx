import { zodResolver } from '@hookform/resolvers/zod';
import { type Dish, nextWeekOf, planDates, planEnd } from '@the-keep/shared';
import { type ReactNode, useState } from 'react';
import { useForm, useFormContext, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { useDocumentEditor } from '@/api/editor';
import { Alert } from '@/components/Alert';
import { ConfirmButton } from '@/components/ConfirmDialog';
import { Loading, QueryError } from '@/components/QueryState';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { FormRow, SaveBar, SummaryField } from '@/components/ui/form-row';
import { Input } from '@/components/ui/input';
import { focusRing } from '@/components/ui/styles';
import { Textarea } from '@/components/ui/textarea';
import { dayLine, dayNumber, shortDay, todayIso, weekdayName, weekdayShort } from '@/lib/dates';
import { lastPlanned, mealPath, useWeeks, type Week, weekOfDocument } from '@/lib/meals';
import { cn } from '@/lib/utils';
import { DishPicker } from '@/routes/meals/DishPicker';
import {
  type DishListName,
  type MealFormInput,
  type MealFormOutput,
  mealFormSchema,
  mealFrontmatter,
  mealValues,
  newMeal,
} from '@/routes/meals/form';

const isDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text);

/**
 * Plan a week, or change one (docs/phases/05-meals.md). A new week starts seven days
 * after the last one, on whatever day that was (the first on a Sunday), and the date is a
 * field: moving the shopping day is changing it once. Breakfast, lunch and the staples
 * come forward from the week before. Each night takes recipes from the picker or plain
 * words, and a note for the fridge.
 */
export function MealPlanEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const editor = useDocumentEditor('mealplan', id);
  const { query, weeks } = useWeeks();

  if (editor.existing.isError || query.isError)
    return <QueryError queries={[editor.existing, query]} />;
  if ((id && editor.existing.isPending) || query.isPending) return <Loading />;

  const existing = editor.existing.data;
  const week = existing ? weekOfDocument(existing) : null;
  const previous = week ? undefined : weeks[0];
  const defaults = week
    ? mealValues(week.plan)
    : newMeal(
        nextWeekOf(
          weeks.map((w) => w.weekOf),
          todayIso(),
        ),
        previous?.plan,
      );

  return (
    <div className="mx-auto grid w-full max-w-[60rem] gap-6">
      <div>
        <p className="eyebrow">
          <Link to={mealPath(id)} className="hover:text-text">
            Meals
          </Link>
        </p>
        <h1 className="mt-1 page-title">Plan the week</h1>
      </div>
      <MealForm
        key={existing?.version.id ?? 'new'}
        defaultValues={defaults}
        weeks={weeks}
        editing={id}
        carriedFrom={previous}
        error={editor.error?.message ?? null}
        pending={editor.pending}
        onSubmit={async ({ summary, ...values }) => {
          const saved = await editor.save({
            frontmatter: mealFrontmatter(values, week?.plan.groceries ?? []),
            body: existing?.version.body ?? '',
            summary,
          });
          navigate(mealPath(saved));
        }}
      />
      {existing && (
        <div className="border-t border-border pt-4">
          <ConfirmButton
            label="Delete this week"
            className="-ml-3 text-wrong"
            title="Delete this week?"
            confirmLabel="Yes, delete"
            pending={editor.pending}
            onConfirm={async () => {
              await editor.remove();
              navigate(mealPath());
            }}
          >
            Its versions stay in the database; it stops listing.
          </ConfirmButton>
        </div>
      )}
    </div>
  );
}

function MealForm({
  defaultValues,
  weeks,
  editing,
  carriedFrom,
  error,
  pending,
  onSubmit,
}: {
  defaultValues: MealFormInput;
  weeks: Week[];
  /** The id of the week being changed; undefined when making one. */
  editing: string | undefined;
  /** The week a new one took its breakfast, lunch and staples from. */
  carriedFrom: Week | undefined;
  error: string | null;
  pending: boolean;
  onSubmit(values: MealFormOutput): Promise<void>;
}) {
  const form = useForm<MealFormInput, unknown, MealFormOutput>({
    resolver: zodResolver(mealFormSchema),
    defaultValues,
  });
  const { control } = form;
  const weekOf = useWatch({ control, name: 'weekOf' });
  const dates = isDate(weekOf) ? planDates(weekOf) : null;
  /** One picker open at a time: the name of the list it adds to. */
  const [open, setOpen] = useState<DishListName | null>(null);
  const planned = lastPlanned(weeks, editing);
  const twin = weeks.find((w) => w.weekOf === weekOf && w.id !== editing);

  const slot = (name: DishListName) => ({
    name,
    open: open === name,
    onToggle: () => setOpen(open === name ? null : name),
    lastPlanned: planned,
  });

  return (
    <Form {...form}>
      <form
        className="grid gap-8"
        noValidate
        onSubmit={form.handleSubmit(async (values) => {
          if (twin) {
            form.setError('weekOf', { message: 'That week is already planned.' });
            return;
          }
          await onSubmit(values);
        })}
      >
        {error && <Alert tone="danger">{error}</Alert>}

        <FormRow
          control={control}
          name="weekOf"
          label="Starts"
          className="max-w-xs"
          hint={
            twin ? (
              <>
                That week is already planned.{' '}
                <Link to={mealPath(twin.id)} className="text-accent hover:underline">
                  Open it
                </Link>
              </>
            ) : dates ? (
              `Through ${dayLine(planEnd(weekOf))}. The next week will follow this one.`
            ) : (
              'The first day of the week.'
            )
          }
        >
          {(field) => <Input type="date" {...field} />}
        </FormRow>

        <div className="flex flex-wrap items-start gap-x-14 gap-y-8">
          <section aria-labelledby="dinner-heading" className="min-w-0 grow-[999] basis-[28rem]">
            <h2 id="dinner-heading" className="eyebrow">
              Dinner
            </h2>
            <ol className="mt-3 divide-y divide-border border-y border-border">
              {defaultValues.dinners.map((_, i) => {
                const date = dates?.[i];
                const day = date ? weekdayName(date) : `Night ${i + 1}`;
                return (
                  <li key={i} aria-label={day} className="py-3">
                    <DishSlot
                      {...slot(`dinners.${i}.dishes`)}
                      label={day}
                      note={`dinners.${i}.note`}
                      heading={
                        <p className="w-16 shrink-0 text-sm text-muted">
                          <span className="font-semibold text-text">
                            {date ? weekdayShort(date) : i + 1}
                          </span>{' '}
                          {date && <span className="tabular-nums">{dayNumber(date)}</span>}
                        </p>
                      }
                    />
                  </li>
                );
              })}
            </ol>
          </section>

          <div className="grid min-w-0 grow basis-64 gap-8">
            <section aria-labelledby="breakfast-heading">
              <h2 id="breakfast-heading" className="eyebrow border-b border-border pb-2">
                Breakfast
              </h2>
              <div className="mt-3">
                <DishSlot {...slot('breakfast')} label="breakfast" />
              </div>
            </section>
            <section aria-labelledby="lunch-heading">
              <h2 id="lunch-heading" className="eyebrow border-b border-border pb-2">
                Lunch
              </h2>
              <div className="mt-3">
                <DishSlot {...slot('lunch')} label="lunch" />
              </div>
            </section>
            <FormRow
              control={control}
              name="staples"
              label="Staples"
              hint="Bought every week, one to a line. They join the grocery list when it is built."
            >
              {(field) => <Textarea rows={5} {...field} />}
            </FormRow>
            {carriedFrom && (
              <p className="text-[13px] text-muted">
                Breakfast, lunch and staples carried over from the week of{' '}
                {shortDay(carriedFrom.weekOf)}.
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-6 border-t border-border pt-6">
          {editing && <SummaryField control={control} name="summary" />}
          <SaveBar label="Save week" pending={pending}>
            <Button asChild variant="ghost" size="sm">
              <Link to={mealPath(editing)}>Cancel</Link>
            </Button>
          </SaveBar>
        </div>
      </form>
    </Form>
  );
}

/**
 * One list of dishes in the form: what is on it, each removable, and Add, which opens the
 * picker under it. A night also has its note, edited in the same open panel and shown as
 * a line when it is shut.
 */
function DishSlot({
  name,
  label,
  note,
  heading,
  open,
  onToggle,
  lastPlanned: planned,
}: {
  name: DishListName;
  label: string;
  note?: `dinners.${number}.note`;
  heading?: ReactNode;
  open: boolean;
  onToggle(): void;
  lastPlanned: Map<string, string>;
}) {
  const { control, setValue, register, formState } = useFormContext<MealFormInput>();
  const dishes = (useWatch({ control, name }) ?? []) as Dish[];
  const noteText = useWatch({ control, name: note ?? 'summary' });
  const set = (next: Dish[]) => setValue(name, next, { shouldDirty: true, shouldValidate: true });
  const state = control.getFieldState(name, formState);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {heading}
        <ul className="flex min-w-0 flex-wrap items-center gap-2" aria-label={`On ${label}`}>
          {dishes.map((dish, i) => (
            <li
              key={`${dish.recipe ?? dish.text}-${i}`}
              className={cn(
                'inline-flex h-9 max-w-full items-center rounded-sm border pr-0.5 pl-3 text-[15px]',
                dish.recipe ? 'border-border-strong text-text-strong' : 'border-border italic',
              )}
            >
              {/* The padding keeps an italic's last letter from being cut by the truncation. */}
              <span className="truncate pr-1">{dish.text}</span>
              <button
                type="button"
                aria-label={`Remove ${dish.text} from ${label}`}
                className={cn(
                  'relative grid size-8 shrink-0 place-items-center rounded-sm text-muted hover:text-text',
                  'before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[""]',
                  focusRing,
                )}
                onClick={() => set(dishes.filter((_, at) => at !== i))}
              >
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
          <li>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted"
              aria-expanded={open}
              aria-label={open ? `Done with ${label}` : `Add to ${label}`}
              onClick={onToggle}
            >
              {open ? 'Done' : '+ Add'}
            </Button>
          </li>
        </ul>
      </div>
      {state.error?.message && <p className="mt-2 text-sm text-wrong">{state.error.message}</p>}
      {!open && note && noteText && (
        <button
          type="button"
          className={cn(
            'mt-1 block rounded-sm text-left text-sm text-muted italic hover:text-text sm:ml-20',
            focusRing,
          )}
          aria-label={`Note for ${label}: ${noteText}`}
          onClick={onToggle}
        >
          {noteText}
        </button>
      )}
      {open && (
        <div className="mt-3 grid gap-4 rounded-lg border border-border-strong bg-surface p-4">
          <DishPicker
            label={label}
            taken={dishes}
            lastPlanned={planned}
            onPick={(dish) => set([...dishes, dish])}
          />
          {note && (
            <div className="grid gap-2">
              <label htmlFor={`${note}-field`} className="text-[13px] text-muted">
                Note for {label}
              </label>
              <Input
                id={`${note}-field`}
                autoComplete="off"
                placeholder="One line for the fridge"
                className="bg-bg"
                maxLength={200}
                {...register(note)}
              />
            </div>
          )}
        </div>
      )}
    </>
  );
}
