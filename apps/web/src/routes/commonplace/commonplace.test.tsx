import { http, HttpResponse } from 'msw/http';
import { App } from '@/App';
import { philippians, quoteDoc, restless, verseDoc } from '@/test/fixtures';
import { render, screen, userEvent, waitFor, within } from '@/test/render';
import { server } from '@/test/server';

beforeEach(() => window.localStorage.clear());

const VERSE_ID = 'eb2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b';
const QUOTE_ID = '6b2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b';

function mockBook(verses: unknown[] = [verseDoc()], quotes: unknown[] = [quoteDoc()]) {
  const posted: unknown[] = [];
  const deleted: string[] = [];
  const passages: string[] = [];
  server.use(
    http.get('/api/documents', ({ request }) =>
      HttpResponse.json({
        items: new URL(request.url).searchParams.get('type') === 'verse' ? verses : quotes,
      }),
    ),
    http.get('/api/documents/:id', ({ params }) =>
      HttpResponse.json(params.id === VERSE_ID ? verseDoc() : quoteDoc()),
    ),
    http.post('/api/documents', async ({ request }) => {
      const body = (await request.json()) as { type: string };
      posted.push(body);
      return HttpResponse.json(body.type === 'verse' ? verseDoc() : quoteDoc(), { status: 201 });
    }),
    http.post('/api/documents/:id/versions', async ({ request, params }) => {
      posted.push({ id: params.id, ...((await request.json()) as object) });
      return HttpResponse.json(quoteDoc().version, { status: 201 });
    }),
    http.delete('/api/documents/:id', ({ params }) => {
      deleted.push(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
    http.get('/api/passages', ({ request }) => {
      const ref = new URL(request.url).searchParams.get('ref') ?? '';
      passages.push(ref);
      return ref.startsWith('Philippians')
        ? HttpResponse.json({ ...philippians, reference: ref })
        : HttpResponse.json({ error: 'not_found', message: 'passage not found' }, { status: 404 });
    }),
  );
  return { posted, deleted, passages };
}

describe('the commonplace book', () => {
  it('lists both collections with hairlines, each row its editor, and marks the day’s draw', async () => {
    mockBook(
      [
        verseDoc(),
        verseDoc('Psalm 121', 'fb2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b', 'At the wedding.'),
      ],
      [quoteDoc()],
    );
    render(<App />, { route: '/commonplace' });
    expect(await screen.findByRole('heading', { name: 'Commonplace', level: 1 })).toBeVisible();
    const scripture = screen.getByRole('region', { name: 'Scripture' });
    const rows = within(scripture).getAllByRole('listitem');
    expect(rows.map((r) => within(r).getByRole('link').getAttribute('href'))).toEqual([
      `/commonplace/verses/${VERSE_ID}/edit`,
      '/commonplace/verses/fb2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b/edit',
    ]);
    expect(within(scripture).getByText('At the wedding.')).toBeInTheDocument();
    // Exactly one of the two is on the morning page today.
    expect(within(scripture).getAllByText('Today')).toHaveLength(1);

    const quotes = screen.getByRole('region', { name: 'Quotes' });
    expect(within(quotes).getByText(restless.text)).toBeInTheDocument();
    expect(within(quotes).getByText('Augustine, Confessions, I.1')).toBeInTheDocument();
    expect(within(quotes).getByText('Today')).toBeInTheDocument();
    expect(within(quotes).getByRole('link', { name: 'Add a quote' })).toHaveAttribute(
      'href',
      '/commonplace/quotes/new',
    );
    // Home stays lit: the book belongs to the morning page.
    expect(
      screen
        .getAllByRole('link', { name: 'Home' })
        .some((link) => link.getAttribute('aria-current') === 'page'),
    ).toBe(true);
    // New follows the place.
    expect(screen.getByRole('link', { name: /New quote/ })).toBeInTheDocument();
    // No accent, no counts.
    expect(document.querySelector('main .text-accent, main .bg-accent')).toBeNull();
  });

  it('says so when a collection is empty', async () => {
    mockBook([], []);
    render(<App />, { route: '/commonplace' });
    expect(await screen.findByText('No passages yet.')).toBeInTheDocument();
    expect(screen.getByText('No quotes yet.')).toBeInTheDocument();
  });

  it('keeps a passage by its reference: a range reads, previews, and saves the standard way', async () => {
    const user = userEvent.setup();
    const { posted, passages } = mockBook([], []);
    render(<App />, { route: '/commonplace/verses/new' });
    const field = await screen.findByLabelText('Reference');
    await user.type(field, 'phil 4:4–9');
    // The preview is the passage itself, as the morning page will show it.
    const preview = await screen.findByRole('region', { name: 'Preview' });
    expect(within(preview).getByRole('heading', { name: 'Philippians 4:4–9' })).toBeVisible();
    expect(await within(preview).findByText(/whatever is true/)).toBeInTheDocument();
    expect(passages).toEqual(['Philippians 4:4-9']);

    await user.type(screen.getByLabelText('Note'), 'Rejoice.');
    await user.click(screen.getByRole('button', { name: 'Keep' }));
    await waitFor(() =>
      expect(posted).toEqual([
        {
          type: 'verse',
          frontmatter: { reference: 'Philippians 4:4-9' },
          body: 'Rejoice.',
          summary: '',
          tags: [],
          authoredAt: null,
        },
      ]),
    );
    expect(await screen.findByRole('heading', { name: 'Commonplace', level: 1 })).toBeVisible();
  });

  it('refuses a reference no Bible has, and one already kept', async () => {
    const user = userEvent.setup();
    const { posted } = mockBook([verseDoc()], []);
    render(<App />, { route: '/commonplace/verses/new' });
    const field = await screen.findByLabelText('Reference');
    await user.type(field, 'Hezekiah 3:16');
    await user.click(screen.getByRole('button', { name: 'Keep' }));
    expect(await screen.findByText(/as a Bible gives them/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Preview' })).toBeNull();

    await user.clear(field);
    await user.type(field, 'Phil 4:8');
    await user.click(screen.getByRole('button', { name: 'Keep' }));
    expect(await screen.findByText('Philippians 4:8 is already kept.')).toBeInTheDocument();
    expect(posted).toEqual([]);
  });

  it('keeps a quote: the words, and an author and source only when given', async () => {
    const user = userEvent.setup();
    const { posted } = mockBook([], []);
    render(<App />, { route: '/commonplace/quotes/new' });
    await user.click(await screen.findByRole('button', { name: 'Keep' }));
    expect(await screen.findByText('The words themselves.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('The words'), 'Know thyself.');
    await user.click(screen.getByRole('button', { name: 'Keep' }));
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({
      type: 'quote',
      frontmatter: { text: 'Know thyself.' },
      body: '',
    });
    expect(Object.keys((posted[0] as { frontmatter: object }).frontmatter)).toEqual(['text']);
  });

  it('edits a quote as a new version and removes one only after asking', async () => {
    const user = userEvent.setup();
    const { posted, deleted } = mockBook();
    render(<App />, { route: `/commonplace/quotes/${QUOTE_ID}/edit` });
    const words = await screen.findByLabelText('The words');
    expect(words).toHaveValue(restless.text);
    expect(screen.getByLabelText('Who said it')).toHaveValue('Augustine');
    await user.clear(screen.getByLabelText('Where'));
    await user.type(screen.getByLabelText('Where'), 'Confessions');
    await user.click(screen.getByRole('button', { name: 'Keep' }));
    await waitFor(() =>
      expect(posted).toEqual([
        {
          id: QUOTE_ID,
          frontmatter: { text: restless.text, author: 'Augustine', source: 'Confessions' },
          body: '',
          summary: 'edited',
          authoredAt: null,
        },
      ]),
    );

    render(<App />, { route: `/commonplace/quotes/${QUOTE_ID}/edit` });
    await user.click((await screen.findAllByRole('button', { name: 'Remove from the book' }))[0]!);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Remove this quote?')).toBeInTheDocument();
    expect(deleted).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(deleted).toEqual([QUOTE_ID]));
  });

  it('opens a kept passage with its reference as a page prints it', async () => {
    mockBook();
    render(<App />, { route: `/commonplace/verses/${VERSE_ID}/edit` });
    expect(await screen.findByRole('heading', { name: 'Philippians 4:8', level: 1 })).toBeVisible();
    expect(screen.getByLabelText('Reference')).toHaveValue('Philippians 4:8');
    expect(screen.getByRole('link', { name: 'Commonplace' })).toHaveAttribute(
      'href',
      '/commonplace',
    );
  });
});
