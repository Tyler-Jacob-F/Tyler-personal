import { http, HttpResponse } from 'msw/http';
import { Route, Routes } from 'react-router';
import { GatehouseHost } from '@/components/GatehouseHost';
import { Loading } from '@/components/QueryState';
import { GATEHOUSE_PATH } from '@/lib/gatehouse';
import {
  CLOSE_AFTER_MS,
  enableEpisodes,
  OPEN_AFTER_MS,
  resetEpisodes,
  SETTLE_MS,
} from '@/lib/gatehouse-episode';
import { FLAGS_KEY, resetSession } from '@/lib/gatehouse-session';
import { GATE_OPEN, NARRATION, ROOMS, TITLE, TRIGGERS } from '@/lib/gatehouse-world';
import { beginRequest, endRequest, resetTrace } from '@/lib/trace';
import { GatehousePage } from '@/routes/gatehouse/GatehousePage';
import { act, fireEvent, render, screen, userEvent, within } from '@/test/render';
import { server } from '@/test/server';

const gate = ROOMS.gatehouse.closed!.north!;

/** Start each test at the gate, with it shut unless the test says it was opened before. */
function begin({ open = false } = {}) {
  window.localStorage.clear();
  if (open) window.localStorage.setItem(FLAGS_KEY, JSON.stringify([GATE_OPEN]));
  resetTrace();
  resetSession();
  resetEpisodes();
  enableEpisodes(true);
}
beforeEach(() => begin());

/** Past the title screen. */
const start = () => fireEvent.click(screen.getByRole('button', { name: TITLE.start }));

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

  it('opens over a slow one as a room, with the house heard waking and the wait in the prompt', () => {
    const { rerender } = render(<Screen waiting />);
    const id = beginRequest('GET', '/api/documents');
    pass(OPEN_AFTER_MS);
    // First the title: plainly a loading screen, with the tower and the invitation.
    const dialog = screen.getByRole('dialog', { name: TITLE.loading });
    expect(within(dialog).getByRole('img', { name: TITLE.artLabel })).toBeInTheDocument();
    expect(within(dialog).getByRole('status')).toHaveTextContent(`${TITLE.loading} · 1.5 s`);
    expect(dialog).toHaveTextContent(TITLE.why);
    expect(dialog).toHaveTextContent(TITLE.welcome);
    expect(within(dialog).queryByRole('log')).toBeNull();

    fireEvent.keyDown(dialog, { key: 'Enter' });
    const log = within(dialog).getByRole('log');
    expect(log).toHaveTextContent(ROOMS.gatehouse.name);
    expect(log).toHaveTextContent('[Exits: north (closed)]');
    expect(log).toHaveTextContent(NARRATION.asleep);
    expect(within(dialog).getByRole('status', { name: 'Prompt' })).toHaveTextContent('<1.5 s>');

    pass(2_000);
    expect(log).toHaveTextContent(NARRATION.stirring[0]![1]);
    expect(within(dialog).getByRole('status', { name: 'Prompt' })).toHaveTextContent(
      '<3.5 s · waking, probably>',
    );

    act(() =>
      endRequest(id, { status: 200, server: { fn: 3_400, db: 3_300, wake: 3_000, cold: true } }),
    );
    rerender(<Screen waiting={false} />);
    pass(SETTLE_MS);
    expect(log).toHaveTextContent(NARRATION.awake);
    expect(within(dialog).getByRole('status', { name: 'Prompt' })).toHaveTextContent(
      '<page ready>',
    );
    expect(screen.getByRole('dialog', { name: TITLE.ready })).toBe(dialog);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Go in' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('The page')).toBeInTheDocument();
  });

  it('left on its title, lights the window and gets out of the way when the page lands', () => {
    const { rerender } = render(<Screen waiting />);
    pass(OPEN_AFTER_MS);
    const tower = screen.getByRole('img', { name: TITLE.artLabel });
    expect(tower.querySelector('[data-window]')).toBeNull();
    rerender(<Screen waiting={false} />);
    pass(SETTLE_MS);
    expect(screen.getByRole('status')).toHaveTextContent(TITLE.ready);
    expect(tower.querySelector('[data-window="lit"]')).not.toBeNull();
    pass(CLOSE_AFTER_MS);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('The page')).toBeInTheDocument();
  });

  it('says so each time the API answers that the database is still waking', () => {
    render(<Screen waiting />);
    const first = beginRequest('GET', '/api/me');
    pass(OPEN_AFTER_MS);
    start();
    act(() => endRequest(first, { status: 503, code: 'waking' }));
    expect(screen.getByRole('log')).toHaveTextContent(NARRATION.stillWaking);
  });

  it('stays for a player who has touched it, with the trace a command away', () => {
    begin({ open: true });
    const { rerender } = render(<Screen waiting />);
    const id = beginRequest('GET', '/api/documents');
    pass(OPEN_AFTER_MS);
    start();
    fireEvent.click(screen.getByRole('button', { name: 'take lantern' }));
    act(() =>
      endRequest(id, { status: 200, server: { fn: 900, db: 800, wake: 700, cold: false } }),
    );
    rerender(<Screen waiting={false} />);
    pass(SETTLE_MS + CLOSE_AFTER_MS + 5_000);
    const log = screen.getByRole('log');
    expect(log).toHaveTextContent(NARRATION.stay);

    fireEvent.click(screen.getByRole('button', { name: 'trace' }));
    expect(log).toHaveTextContent('the undercroft (Aurora): 800 ms · woke in 700 ms');

    // Walking on clears the screen: the gatehouse and everything said in it are gone.
    fireEvent.click(screen.getByRole('button', { name: 'north' }));
    expect(log).toHaveTextContent(ROOMS.courtyard.name);
    expect(log).not.toHaveTextContent(ROOMS.gatehouse.name);
    expect(log).not.toHaveTextContent(NARRATION.stay);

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
  /** The page, past its title screen. */
  const play = (auth?: { signedIn: boolean }) => {
    const view = page(auth);
    expect(screen.getByText(TITLE.visiting)).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
    start();
    return view;
  };

  it('keeps the gate shut until the word is said, and remembers that it was', async () => {
    const user = userEvent.setup();
    const view = play();
    const log = screen.getByRole('log');
    const prompt = screen.getByLabelText('Command');
    expect(log).toHaveTextContent('[Exits: north (closed)]');
    expect(screen.queryByRole('button', { name: 'north' })).toBeNull();

    await user.type(prompt, 'n{Enter}');
    expect(log).toHaveTextContent(gate.text);
    await user.click(screen.getByRole('button', { name: 'examine gate' }));
    expect(log).toHaveTextContent('SPEAK, FRIEND, AND ENTER');
    await user.type(prompt, 'say Mellon{Enter}');
    expect(log).toHaveTextContent(TRIGGERS[0]!.text);

    await user.type(prompt, 'n{Enter}');
    expect(log).toHaveTextContent(ROOMS.courtyard.name);
    expect(log).not.toHaveTextContent('SPEAK, FRIEND');
    await user.type(prompt, '{ArrowUp}');
    expect(prompt).toHaveValue('n');

    // A new visit starts at the gate again, and finds it open.
    view.unmount();
    resetSession();
    play();
    expect(screen.getByRole('log')).toHaveTextContent('[Exits: north]');
  });

  it('knocks with a real request and prints its trace', async () => {
    server.use(
      http.get('/api/me', () =>
        HttpResponse.json({}, { headers: { 'server-timing': 'fn;dur=20, db;dur=12' } }),
      ),
    );
    const user = userEvent.setup();
    play();
    await user.click(screen.getByRole('button', { name: 'knock' }));
    expect(await screen.findByText(NARRATION.known)).toBeInTheDocument();
    expect(screen.getByRole('log')).toHaveTextContent(/GET \/api\/me · 200 in \d+ ms · network/);
    await user.click(screen.getByRole('button', { name: 'trace' }));
    expect(screen.getByRole('log')).toHaveTextContent('the undercroft (Aurora): 12 ms');
  });

  it('tells a stranger so, from the gateway, without a function running', async () => {
    server.use(
      http.get('/api/me', () => new HttpResponse('{"message":"Unauthorized"}', { status: 401 })),
    );
    const user = userEvent.setup();
    play({ signedIn: false });
    await user.click(screen.getByRole('button', { name: 'knock' }));
    expect(await screen.findByText(NARRATION.unknown)).toBeInTheDocument();
    expect(screen.getByRole('log')).toHaveTextContent('answered before any function ran');
  });

  it('walks through a door into the site', async () => {
    begin({ open: true });
    const user = userEvent.setup();
    play();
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
