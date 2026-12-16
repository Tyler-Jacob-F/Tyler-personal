import { http, HttpResponse } from 'msw/http';
import { Route, Routes } from 'react-router';
import { GatehouseHost } from '@/components/GatehouseHost';
import { Loading } from '@/components/QueryState';
import { GATEHOUSE_PATH } from '@/lib/gatehouse';
import { CLOSE_AFTER_MS, OPEN_AFTER_MS, resetEpisodes, SETTLE_MS } from '@/lib/gatehouse-episode';
import { resetSession } from '@/lib/gatehouse-session';
import { GATE, NARRATION, ROOMS } from '@/lib/gatehouse-world';
import { beginRequest, endRequest, resetTrace } from '@/lib/trace';
import { GatehousePage } from '@/routes/gatehouse/GatehousePage';
import { act, fireEvent, render, screen, userEvent, within } from '@/test/render';
import { server } from '@/test/server';

beforeEach(() => {
  resetTrace();
  resetSession();
  resetEpisodes();
});

/** A screen that waits while `waiting` is true, under the host, as App mounts them. */
function Screen({ waiting }: { waiting: boolean }) {
  return (
    <>
      <GatehouseHost />
      {waiting ? <Loading /> : <p>The page</p>}
    </>
  );
}

describe('the loading screen', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  it('stays out of the way of a quick load', () => {
    const { rerender } = render(<Screen waiting />);
    pass(OPEN_AFTER_MS - 100);
    rerender(<Screen waiting={false} />);
    pass(5_000);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('The page')).toBeInTheDocument();
  });

  it('opens over a slow one, narrates the real request, and gets out of the way when it lands', () => {
    const { rerender } = render(<Screen waiting />);
    const id = beginRequest('GET', '/api/documents');
    pass(OPEN_AFTER_MS);
    const dialog = screen.getByRole('dialog', { name: 'The gatehouse' });
    const log = within(dialog).getByRole('log');
    expect(log).toHaveTextContent(NARRATION.arrive);
    expect(log).toHaveTextContent(GATE.down);
    expect(log).toHaveTextContent(NARRATION.call);
    expect(within(dialog).getAllByText('GET /api/documents').length).toBeGreaterThan(0);

    pass(2_000);
    expect(log).toHaveTextContent(NARRATION.stirring[0]![1]);
    expect(within(dialog).getByText('waking, probably')).toBeInTheDocument();

    act(() =>
      endRequest(id, { status: 200, server: { fn: 3_400, db: 3_300, wake: 3_000, cold: true } }),
    );
    rerender(<Screen waiting={false} />);
    pass(SETTLE_MS);
    expect(log).toHaveTextContent(NARRATION.open);
    expect(log).toHaveTextContent('3.0 s of it waking');
    expect(within(dialog).getByRole('button', { name: 'Go in' })).toBeInTheDocument();

    pass(CLOSE_AFTER_MS);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('The page')).toBeInTheDocument();
  });

  it('says so each time the API answers that the database is still waking', () => {
    render(<Screen waiting />);
    const first = beginRequest('GET', '/api/me');
    pass(OPEN_AFTER_MS);
    act(() => endRequest(first, { status: 503, code: 'waking' }));
    expect(screen.getByRole('log')).toHaveTextContent(NARRATION.stillWaking);
  });

  it('stays for a player who has touched it, until they leave', () => {
    const { rerender } = render(<Screen waiting />);
    pass(OPEN_AFTER_MS);
    fireEvent.click(screen.getByRole('button', { name: 'take lantern' }));
    fireEvent.click(screen.getByRole('button', { name: 'north' }));
    expect(screen.getByRole('log')).toHaveTextContent(GATE.blocked);

    rerender(<Screen waiting={false} />);
    pass(SETTLE_MS + CLOSE_AFTER_MS + 5_000);
    const log = screen.getByRole('log');
    expect(log).toHaveTextContent(NARRATION.stay);
    fireEvent.click(screen.getByRole('button', { name: 'north' }));
    expect(log).toHaveTextContent(ROOMS.courtyard.name);

    fireEvent.click(screen.getByRole('button', { name: 'Go in' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is put away by Escape for the rest of the wait', () => {
    render(<Screen waiting />);
    pass(OPEN_AFTER_MS);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    pass(10_000);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });
});

describe('/gatehouse', () => {
  const page = (auth?: { signedIn: boolean }) =>
    render(
      <Routes>
        <Route path={GATEHOUSE_PATH} element={<GatehousePage />} />
        <Route path="/recipes" element={<p>Recipes</p>} />
        <Route path="/" element={<p>Home</p>} />
      </Routes>,
      { route: GATEHOUSE_PATH, auth },
    );

  it('describes the room with the gate up, takes typed commands and recalls them', async () => {
    const user = userEvent.setup();
    page();
    const log = screen.getByRole('log');
    expect(log).toHaveTextContent(ROOMS.gatehouse.name);
    expect(log).toHaveTextContent(GATE.up);

    const prompt = screen.getByLabelText('Command');
    await user.type(prompt, 'n{Enter}');
    expect(log).toHaveTextContent(ROOMS.courtyard.name);
    await user.type(prompt, '{ArrowUp}');
    expect(prompt).toHaveValue('n');
  });

  it('knocks with a real request and prints its trace', async () => {
    server.use(
      http.get('/api/me', () =>
        HttpResponse.json({}, { headers: { 'server-timing': 'fn;dur=20, db;dur=12' } }),
      ),
    );
    const user = userEvent.setup();
    page();
    await user.click(screen.getByRole('button', { name: 'knock' }));
    expect(await screen.findByText(NARRATION.known)).toBeInTheDocument();
    expect(screen.getByRole('log')).toHaveTextContent(/GET \/api\/me · 200 in \d+ ms · network/);
    expect(screen.getByRole('list', { name: 'Request trace' })).toHaveTextContent('12 ms');
  });

  it('tells a stranger so, from the gateway, without a function running', async () => {
    server.use(
      http.get('/api/me', () => new HttpResponse('{"message":"Unauthorized"}', { status: 401 })),
    );
    const user = userEvent.setup();
    page({ signedIn: false });
    await user.click(screen.getByRole('button', { name: 'knock' }));
    expect(await screen.findByText(NARRATION.unknown)).toBeInTheDocument();
    expect(screen.getByRole('log')).toHaveTextContent('answered before any function ran');
  });

  it('walks through a door into the site, and leaves for home', async () => {
    const user = userEvent.setup();
    page();
    const prompt = screen.getByLabelText('Command');
    await user.type(prompt, 'n{Enter}e{Enter}enter{Enter}');
    expect(await screen.findByText('Recipes')).toBeInTheDocument();
  });
});

describe('the shortcut', () => {
  it('opens the gatehouse on a backtick, but not from inside a field', async () => {
    const user = userEvent.setup();
    render(
      <>
        <GatehouseHost />
        <Routes>
          <Route path={GATEHOUSE_PATH} element={<p>At the gate</p>} />
          <Route path="/" element={<input aria-label="Search" />} />
        </Routes>
      </>,
    );
    await user.type(screen.getByLabelText('Search'), '`');
    expect(screen.queryByText('At the gate')).toBeNull();
    screen.getByLabelText('Search').blur();
    await user.keyboard('`');
    expect(await screen.findByText('At the gate')).toBeInTheDocument();
  });
});
