import { http, HttpResponse } from 'msw/http';
import { App } from '@/App';
import { todays } from '@/lib/commonplace';
import { dayHeading, todayIso } from '@/lib/dates';
import { philippians, quoteDoc, restless, verseDoc } from '@/test/fixtures';
import { render, screen, userEvent, waitFor, within } from '@/test/render';
import { server } from '@/test/server';

const today = todayIso();

beforeEach(() => window.localStorage.clear());

/** The two collections by type, and what `/api/passages` answers (null: no source knows it). */
function mockBook({
  verses = [] as unknown[],
  quotes = [] as unknown[],
  passage = philippians as unknown,
} = {}) {
  const asked: Array<{ type: string | null; limit: string | null }> = [];
  const passages: Array<{ ref: string | null; translation: string | null }> = [];
  server.use(
    http.get('/api/documents', ({ request }) => {
      const url = new URL(request.url);
      const type = url.searchParams.get('type');
      asked.push({ type, limit: url.searchParams.get('limit') });
      return HttpResponse.json({ items: type === 'verse' ? verses : quotes });
    }),
    http.get('/api/passages', ({ request }) => {
      const url = new URL(request.url);
      passages.push({
        ref: url.searchParams.get('ref'),
        translation: url.searchParams.get('translation'),
      });
      return passage
        ? HttpResponse.json(passage)
        : HttpResponse.json({ error: 'not_found', message: 'passage not found' }, { status: 404 });
    }),
  );
  return { asked, passages };
}

describe('the morning page', () => {
  it('reads top to bottom: the day, a passage with the one accent, a quote signed underneath', async () => {
    const { asked, passages } = mockBook({ verses: [verseDoc()], quotes: [quoteDoc()] });
    render(<App />, { route: '/' });
    const page = await screen.findByRole('article', { name: 'Morning' });
    const { weekday, date } = dayHeading(today);
    expect(within(page).getByText(weekday)).toBeInTheDocument();
    expect(within(page).getByRole('heading', { name: date, level: 1 })).toBeInTheDocument();

    const passage = await within(page).findByRole('region', { name: 'Philippians 4:8' });
    expect(within(passage).getByRole('heading', { name: 'Philippians 4:8' })).toHaveClass(
      'text-accent',
    );
    // The text is fetched from the reference, in the ESV until the device chooses, and
    // a passage this short is set a size up.
    const text = await within(passage).findByText(/whatever is true, whatever is honorable/);
    expect(text).toHaveClass('font-serif', 'text-[22px]');
    expect(passages).toEqual([{ ref: 'Philippians 4:8', translation: 'esv' }]);
    expect(within(passage).getByRole('link', { name: 'ESV' })).toHaveAttribute(
      'href',
      'https://www.esv.org',
    );
    expect(within(passage).getByRole('combobox', { name: 'Translation' })).toHaveValue('esv');

    const quote = within(page).getByRole('region', { name: 'Quote' });
    expect(within(quote).getByText(restless.text)).toHaveClass('reading');
    expect(within(quote).getByText(/Augustine,/)).toBeInTheDocument();
    expect(within(quote).getByText('Confessions, I.1').tagName).toBe('CITE');

    // The accent appears exactly once on the page.
    expect(page.querySelectorAll('.text-accent, .bg-accent, .border-accent')).toHaveLength(1);
    // Each collection is asked for whole: the draw needs every item.
    expect(asked).toEqual(
      expect.arrayContaining([
        { type: 'verse', limit: '500' },
        { type: 'quote', limit: '500' },
      ]),
    );
    expect(within(page).getByRole('link', { name: 'commonplace book' })).toHaveAttribute(
      'href',
      '/commonplace',
    );
  });

  it('honors the "never" list: nothing to do, no counts, no greeting, no second draw', async () => {
    mockBook({ verses: [verseDoc()], quotes: [quoteDoc()] });
    render(<App />, { route: '/' });
    const page = await screen.findByRole('article', { name: 'Morning' });
    await within(page).findByText(/whatever is true/);
    expect(within(page).queryAllByRole('button')).toEqual([]);
    expect(within(page).queryByText(/good morning|hello|tyler/i)).toBeNull();
    expect(within(page).queryByText(/\b\d+ (quotes|passages|verses)\b/i)).toBeNull();
    expect(within(page).queryByText(/another|shuffle|next/i)).toBeNull();
    expect(page.querySelector('.text-wrong, .bg-wrong')).toBeNull();
  });

  it('shows the day’s draw from each collection, the one the date chooses', async () => {
    const verses = ['Philippians 4:8', 'Psalm 121', 'Romans 8:38-39', 'John 1:1-5'].map(
      (reference, i) => verseDoc(reference, `e${i}2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b`),
    );
    const quotes = ['One.', 'Two.', 'Three.'].map((text, i) =>
      quoteDoc({ title: text, text }, `6${i}2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b`),
    );
    const { passages } = mockBook({ verses, quotes, passage: null });
    render(<App />, { route: '/' });
    const page = await screen.findByRole('article', { name: 'Morning' });
    const kept = (docs: typeof verses) =>
      docs.map((d) => ({ id: d.document.id, item: d.version.frontmatter, note: '' }));
    const verse = todays(kept(verses), today, 'verse')!.item as {
      title: string;
      reference: string;
    };
    const quote = todays(kept(quotes), today, 'quote')!.item as { text: string };
    expect(await within(page).findByRole('heading', { name: verse.title })).toBeInTheDocument();
    expect(within(page).getByRole('region', { name: 'Quote' })).toHaveTextContent(quote.text);
    // One passage is fetched, not the collection.
    await waitFor(() => expect(passages).toEqual([{ ref: verse.reference, translation: 'esv' }]));
    expect(within(page).getAllByRole('heading', { level: 2 })).toHaveLength(1);
  });

  it('keeps the reference standing when no source can serve the passage', async () => {
    mockBook({ verses: [verseDoc('Romans 8:38-39')], quotes: [], passage: null });
    render(<App />, { route: '/' });
    const passage = await screen.findByRole('region', { name: 'Romans 8:38–39' });
    expect(
      await within(passage).findByText('Romans 8:38-39 could not be found; read it from a Bible.'),
    ).toBeInTheDocument();
    // The other collection is empty: one quiet line and the way to start it.
    expect(screen.getByText(/No quotes are kept yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add a quote' })).toHaveAttribute(
      'href',
      '/commonplace/quotes/new',
    );
  });

  it('reads the passage in the translation the device chose, and remembers the choice', async () => {
    const { passages } = mockBook({ verses: [verseDoc()], quotes: [] });
    render(<App />, { route: '/' });
    const select = await screen.findByRole('combobox', { name: 'Translation' });
    await screen.findByText(/whatever is true/);
    await userEvent.selectOptions(select, 'kjv');
    await waitFor(() =>
      expect(passages.at(-1)).toEqual({ ref: 'Philippians 4:8', translation: 'kjv' }),
    );
    expect(window.localStorage.getItem('keep.translation')).toBe('kjv');
  });

  it('sets a long passage at the reading size and shows a note in italic', async () => {
    const long = {
      ...philippians,
      reference: 'Psalm 121',
      verses: Array.from({ length: 8 }, (_, i) => ({
        chapter: 121,
        verse: i + 1,
        text: 'I lift up my eyes to the hills. From where does my help come? My help comes from the Lord.',
      })),
    };
    mockBook({
      verses: [verseDoc('Psalm 121', undefined, 'Read at the wedding.')],
      quotes: [quoteDoc(undefined, undefined, 'From the first page.')],
      passage: long,
    });
    render(<App />, { route: '/' });
    const passage = await screen.findByRole('region', { name: 'Psalm 121' });
    expect(await within(passage).findByText(/I lift up my eyes/)).toHaveClass('reading');
    expect(within(passage).getByText('Read at the wedding.')).toHaveClass('italic');
    expect(screen.getByText('From the first page.')).toHaveClass('italic');
  });

  it('says how to begin when nothing is kept', async () => {
    mockBook();
    render(<App />, { route: '/' });
    const page = await screen.findByRole('article', { name: 'Morning' });
    expect(await within(page).findByText(/Nothing is kept yet/)).toBeInTheDocument();
    expect(within(page).getByRole('link', { name: 'a passage' })).toHaveAttribute(
      'href',
      '/commonplace/verses/new',
    );
    expect(within(page).getByRole('link', { name: 'a quote' })).toHaveAttribute(
      'href',
      '/commonplace/quotes/new',
    );
    expect(page.querySelector('.text-accent')).toBeNull();
  });

  it('shows one error when a collection cannot be read', async () => {
    server.use(
      http.get('/api/documents', () =>
        HttpResponse.json(
          { error: 'internal', message: 'The database is waking.' },
          { status: 500 },
        ),
      ),
    );
    render(<App />, { route: '/' });
    expect(await screen.findByRole('alert')).toHaveTextContent('The database is waking.');
  });
});
