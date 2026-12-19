import { http, HttpResponse } from 'msw/http';
import { App } from '@/App';
import { addDays, dayRange, todayIso, weekdayName } from '@/lib/dates';
import { ids, MEALPLAN_ID, mealPlanDoc, recipeDoc } from '@/test/fixtures';
import { render, screen, userEvent, waitFor, within } from '@/test/render';
import { server } from '@/test/server';

beforeEach(() => window.localStorage.clear());

const today = todayIso();
/** A week that holds today, whatever day the suite runs: it began two days ago. */
const weekOf = addDays(today, -2);
const dates = Array.from({ length: 7 }, (_, i) => addDays(weekOf, i));
const day = (night: number) => weekdayName(dates[night]!);
const LAST_ID = 'bb2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b';

const chiliDish = { text: 'Chili', recipe: ids.doc };

function nights(...planned: Array<[number, Record<string, unknown>]>) {
  return Array.from(
    { length: 7 },
    (_, i) => planned.find(([night]) => night === i)?.[1] ?? { dishes: [] },
  );
}

const thisWeek = {
  title: 'This week',
  weekOf,
  dinners: nights(
    [0, { dishes: [chiliDish, { text: 'cornbread' }], note: 'Double batch.' }],
    [2, { dishes: [{ text: 'Leftover chili' }] }],
  ),
  breakfast: [{ text: 'Steel-cut oats' }],
  lunch: [{ text: 'Sandwiches' }],
  staples: ['Milk'],
  groceries: [
    { text: '2 lb ground chuck', group: 'Chili', recipe: ids.doc, have: false },
    { text: '1 onion, diced', group: 'Chili', recipe: ids.doc, have: true },
    { text: 'Milk', group: 'Staples', have: false },
  ],
};

function mockMeals(plans: Array<ReturnType<typeof mealPlanDoc>> = [mealPlanDoc(thisWeek)]) {
  const posted: Array<Record<string, unknown>> = [];
  const deleted: string[] = [];
  const searched: string[] = [];
  server.use(
    http.get('/api/documents/search', ({ request }) => {
      const url = new URL(request.url);
      searched.push(url.search);
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const items = 'chili'.includes(q) || q.includes('chili') ? [recipeDoc()] : [];
      return HttpResponse.json({ items, total: 1, q, tags: [] });
    }),
    http.get('/api/documents', ({ request }) =>
      HttpResponse.json({
        items: new URL(request.url).searchParams.get('type') === 'mealplan' ? plans : [recipeDoc()],
      }),
    ),
    http.get('/api/documents/:id', ({ params }) => {
      if (params.id === ids.doc) return HttpResponse.json(recipeDoc());
      const plan = plans.find((p) => p.document.id === params.id);
      return plan
        ? HttpResponse.json(plan)
        : HttpResponse.json({ error: 'not_found', message: 'no such document' }, { status: 404 });
    }),
    http.post('/api/documents', async ({ request }) => {
      const body = (await request.json()) as { frontmatter: Record<string, unknown> };
      posted.push(body);
      const created = mealPlanDoc({ title: 'New', ...body.frontmatter });
      plans.push(created);
      return HttpResponse.json(created, { status: 201 });
    }),
    http.post('/api/documents/:id/versions', async ({ request, params }) => {
      const body = (await request.json()) as { frontmatter: Record<string, unknown> };
      posted.push({ id: params.id, ...body });
      const at = plans.findIndex((p) => p.document.id === params.id);
      const next = mealPlanDoc({ title: 'Saved', ...body.frontmatter }, String(params.id));
      next.version.id = `8${String(params.id).slice(1)}`;
      if (at >= 0) plans[at] = next;
      return HttpResponse.json(next.version, { status: 201 });
    }),
    http.delete('/api/documents/:id', ({ params }) => {
      deleted.push(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { posted, deleted, searched, plans };
}

describe('the week', () => {
  it('opens on the week that holds today: seven dinners, breakfast and lunch, and the way to the list', async () => {
    mockMeals();
    render(<App />, { route: '/meals' });
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: new RegExp(dayRange(weekOf, dates[6]!)),
      }),
    ).toBeVisible();
    // Once on the screen, and once more for the printed sheet, which always says it.
    expect(screen.getAllByText('This week')).toHaveLength(2);

    const dinner = screen.getByRole('region', { name: 'Dinner' });
    expect(within(dinner).getAllByRole('listitem')).toHaveLength(7);
    const first = within(dinner).getByRole('listitem', { name: day(0) });
    expect(within(first).getByRole('link', { name: 'Chili' })).toHaveAttribute(
      'href',
      `/recipes/${ids.doc}`,
    );
    expect(within(first).getByText('cornbread')).toBeInTheDocument();
    expect(within(first).getByText('Double batch.')).toBeInTheDocument();
    // The night's time is its recipe's, start to table.
    expect(await within(first).findByText('3 h')).toBeInTheDocument();
    expect(
      within(within(dinner).getByRole('listitem', { name: day(1) })).getByText('Nothing planned'),
    ).toBeInTheDocument();

    expect(
      within(screen.getByRole('region', { name: 'Breakfast' })).getByText('Steel-cut oats'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Lunch' })).getByText('Sandwiches'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Groceries · 2 to buy' })).toHaveAttribute(
      'href',
      `/meals/${MEALPLAN_ID}/groceries`,
    );
    expect(screen.getByRole('link', { name: 'Edit week' })).toHaveAttribute(
      'href',
      `/meals/${MEALPLAN_ID}/edit`,
    );
    expect(screen.getByRole('link', { name: /Plan the next week/ })).toHaveAttribute(
      'href',
      '/meals/new',
    );
    // What is left to buy rides along for the printer; what is on hand does not.
    const toBuy = screen.getByRole('region', { name: 'Groceries to buy' });
    expect(within(toBuy).getByText('2 lb ground chuck')).toBeInTheDocument();
    expect(within(toBuy).queryByText('1 onion, diced')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meals' })).toHaveAttribute('aria-current', 'page');
  });

  it('says so when nothing is planned, and leads to planning', async () => {
    mockMeals([]);
    render(<App />, { route: '/meals' });
    expect(await screen.findByText(/No week planned yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Plan a week' })).toHaveAttribute('href', '/meals/new');
  });
});

describe('planning a week', () => {
  it('starts a week after the last, carries breakfast, lunch and staples forward, and saves what is picked', async () => {
    const user = userEvent.setup();
    const lastWeekOf = addDays(today, -9);
    const { posted } = mockMeals([mealPlanDoc({ ...thisWeek, weekOf: lastWeekOf }, LAST_ID)]);
    render(<App />, { route: '/meals/new' });

    const next = addDays(lastWeekOf, 7);
    const first = weekdayName(next);
    expect(await screen.findByLabelText('Starts')).toHaveValue(next);
    expect(screen.getByText(/carried over from the week of/)).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: 'On breakfast' })).getByText('Steel-cut oats'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Staples')).toHaveValue('Milk');

    await user.click(screen.getByRole('button', { name: `Add to ${first}` }));
    const field = screen.getByLabelText(`Add to ${first}`);
    await user.type(field, 'chi');
    // Chili was on last week's first night, and the picker says so.
    const result = await screen.findByRole('button', { name: /Chili.*last planned/ });
    await user.click(result);
    await user.type(field, 'rice{Enter}');
    await user.type(screen.getByLabelText(`Note for ${first}`), 'In the oven by 5:15.');
    const on = screen.getByRole('list', { name: `On ${first}` });
    expect(within(on).getByText('Chili')).toBeInTheDocument();
    expect(within(on).getByText('rice')).toBeInTheDocument();
    // Enter in the picker adds words; it does not save the week.
    expect(posted).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Save week' }));
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({
      type: 'mealplan',
      frontmatter: {
        weekOf: next,
        dinners: [
          { dishes: [chiliDish, { text: 'rice' }], note: 'In the oven by 5:15.' },
          ...Array.from({ length: 6 }, () => ({ dishes: [] })),
        ],
        breakfast: [{ text: 'Steel-cut oats' }],
        lunch: [{ text: 'Sandwiches' }],
        staples: ['Milk'],
        // A new week has no list until it is built.
        groceries: [],
      },
    });
    expect(await screen.findByRole('link', { name: 'Edit week' })).toBeInTheDocument();
  });

  it('starts the first week on a Sunday, and the date is a field', async () => {
    mockMeals([]);
    render(<App />, { route: '/meals/new' });
    const starts = (await screen.findByLabelText('Starts')) as HTMLInputElement;
    expect(weekdayName(starts.value)).toBe('Sunday');
    expect(starts.value >= today).toBe(true);
    expect(screen.getByText(/The next week will follow this one/)).toBeInTheDocument();
  });

  it('changes a week as a version with its line, keeping the grocery list it had', async () => {
    const user = userEvent.setup();
    const { posted } = mockMeals();
    render(<App />, { route: `/meals/${MEALPLAN_ID}/edit` });
    await user.click(
      await screen.findByRole('button', { name: `Remove cornbread from ${day(0)}` }),
    );
    await user.type(screen.getByLabelText('What changed'), 'no cornbread');
    await user.click(screen.getByRole('button', { name: 'Save week' }));
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({
      id: MEALPLAN_ID,
      summary: 'no cornbread',
      frontmatter: { weekOf, groceries: thisWeek.groceries },
    });
    const saved = posted[0]!.frontmatter as typeof thisWeek;
    expect(saved.dinners).toHaveLength(7);
    expect(saved.dinners[0]).toEqual({ dishes: [chiliDish], note: 'Double batch.' });
    expect(saved.dinners[2]).toEqual(thisWeek.dinners[2]);
  });

  it('refuses a second plan for a week already planned', async () => {
    const user = userEvent.setup();
    const { posted } = mockMeals();
    render(<App />, { route: '/meals/new' });
    const starts = await screen.findByLabelText('Starts');
    await user.clear(starts);
    await user.type(starts, weekOf);
    expect(await screen.findByRole('link', { name: 'Open it' })).toHaveAttribute(
      'href',
      `/meals/${MEALPLAN_ID}`,
    );
    await user.click(screen.getByRole('button', { name: 'Save week' }));
    expect(posted).toHaveLength(0);
  });
});

describe('the grocery list', () => {
  it('builds from the week’s recipes and staples, as one saved version', async () => {
    const user = userEvent.setup();
    const { posted } = mockMeals([mealPlanDoc({ ...thisWeek, groceries: [] })]);
    render(<App />, { route: `/meals/${MEALPLAN_ID}/groceries` });
    expect(await screen.findByText(/No list yet/)).toBeInTheDocument();
    const build = screen.getByRole('button', { name: 'Build the list' });
    await waitFor(() => expect(build).toBeEnabled());
    await user.click(build);
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({
      id: MEALPLAN_ID,
      summary: 'built the grocery list',
      frontmatter: {
        weekOf,
        groceries: [
          { text: '2 lb ground chuck', group: 'Chili', recipe: ids.doc, have: false },
          { text: '1 onion, diced', group: 'Chili', recipe: ids.doc, have: false },
          { text: 'Milk', group: 'Staples', have: false },
        ],
      },
    });
    // The list is under its recipe, which says the night it is for.
    const chili = await screen.findByRole('region', { name: 'Chili' });
    expect(within(chili).getByText(day(0))).toBeInTheDocument();
    expect(screen.getByText('3 to buy · 0 on hand')).toBeInTheDocument();
  });

  it('strikes what is on hand on the device, then saves the pass once', async () => {
    const user = userEvent.setup();
    const { posted } = mockMeals();
    const view = render(<App />, { route: `/meals/${MEALPLAN_ID}/groceries` });
    expect(await screen.findByText('2 to buy · 1 on hand')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '1 onion, diced' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Save the list' })).toBeDisabled();

    await user.click(screen.getByRole('checkbox', { name: 'Milk' }));
    await user.type(screen.getByLabelText('Add an item'), 'Wrapping paper{Enter}');
    expect(screen.getByText('2 to buy · 2 on hand')).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Extras' })).getByText('Wrapping paper'),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/kept on this device/);
    expect(posted).toHaveLength(0);

    // A reload in the store keeps the place.
    view.unmount();
    render(<App />, { route: `/meals/${MEALPLAN_ID}/groceries` });
    expect(await screen.findByRole('checkbox', { name: 'Milk' })).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Hide on hand' }));
    expect(screen.queryByRole('checkbox', { name: 'Milk' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save the list' }));
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({
      id: MEALPLAN_ID,
      summary: 'struck what is on hand',
      frontmatter: {
        groceries: [
          { text: '2 lb ground chuck', have: false },
          { text: '1 onion, diced', have: true },
          { text: 'Milk', group: 'Staples', have: true },
          { text: 'Wrapping paper', have: false },
        ],
      },
    });
    await waitFor(() => expect(Object.keys(window.localStorage)).toEqual([]));
  });
});

describe('from a recipe to the table', () => {
  it('adds the recipe to a night of an open week, as a version of that week', async () => {
    const user = userEvent.setup();
    const { posted } = mockMeals();
    render(<App />, { route: `/recipes/${ids.doc}` });
    await user.click(await screen.findByRole('button', { name: 'Add to a week' }));
    const menu = screen.getByRole('menu', { name: 'Add to a week' });
    // The week began two days ago: the nights already eaten are not offered.
    const nightsOffered = await within(menu).findAllByRole('menuitem');
    expect(nightsOffered).toHaveLength(5);
    expect(nightsOffered[0]).toHaveTextContent('Leftover chili');
    await user.click(nightsOffered[2]!);
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({
      id: MEALPLAN_ID,
      summary: `added Chili to ${day(4)}`,
    });
    const saved = posted[0]!.frontmatter as typeof thisWeek;
    expect(saved.dinners[4]).toEqual({ dishes: [chiliDish] });
    expect(saved.dinners[0]).toEqual(thisWeek.dinners[0]);
    expect(saved.groceries).toEqual(thisWeek.groceries);
    expect(await screen.findByText(`Added to ${day(4)}`)).toBeInTheDocument();
  });

  it('leads to planning when no week is open', async () => {
    const user = userEvent.setup();
    mockMeals([]);
    render(<App />, { route: `/recipes/${ids.doc}` });
    await user.click(await screen.findByRole('button', { name: 'Add to a week' }));
    expect(await screen.findByRole('menuitem', { name: /Plan one/ })).toHaveAttribute(
      'href',
      '/meals/new',
    );
  });
});
