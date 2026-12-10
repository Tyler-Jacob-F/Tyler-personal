import { http, HttpResponse } from 'msw/http';
import { App } from '@/App';
import novOne from '@/group/fixtures/nov-1-sanctuary.json';
import { readPdfLines } from '@/lib/pdf-text';
import { guideDoc, mockGroup } from '@/test/group';
import { render, screen, userEvent, waitFor, within } from '@/test/render';
import { server } from '@/test/server';

vi.mock('@/lib/pdf-text', () => ({ readPdfLines: vi.fn() }));
const reading = vi.mocked(readPdfLines);

const pdf = (name: string) => new File(['%PDF-1.7'], name, { type: 'application/pdf' });

describe('the guide from its PDF', () => {
  it('fills the form from the week’s PDF, saves nothing until Save, and posts what a person would have typed', async () => {
    const user = userEvent.setup();
    mockGroup('/api');
    const posted: unknown[] = [];
    server.use(
      http.post('/api/documents', async ({ request }) => {
        posted.push(await request.json());
        return HttpResponse.json(guideDoc, { status: 201 });
      }),
    );
    reading.mockResolvedValue(novOne);
    render(<App />, { route: '/group/guide/new' });
    const form = await screen.findByRole('article', { name: 'Guide form' });
    expect(within(form).getByRole('button', { name: 'Fill from the PDF' })).toBeInTheDocument();
    await user.upload(
      within(form).getByLabelText('The week’s PDF'),
      pdf('Nov_1_2026_Sanctuary_Weekly_Guide.pdf'),
    );
    expect(
      await within(form).findByText(/Filled from Nov_1_2026_Sanctuary_Weekly_Guide\.pdf/),
    ).toBeInTheDocument();
    expect(within(form).getByRole('textbox', { name: 'Week' })).toHaveValue('4');
    expect(within(form).getByLabelText('Thursday')).toHaveValue('2026-11-05');
    expect(within(form).getByRole('textbox', { name: 'Title' })).toHaveValue(
      'A School for the Formation of the Saints',
    );
    expect(within(form).getByRole('textbox', { name: 'Readings' })).toHaveValue(
      'Ephesians 1:15–23\nMatthew 5:1–12',
    );
    expect(
      (within(form).getByRole('textbox', { name: 'Opening prayer' }) as HTMLTextAreaElement).value,
    ).toMatch(/^Leader: O God and Father of all.*\n\nPeople: Let the whole earth/);
    expect(posted).toHaveLength(0);

    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({
      type: 'guide',
      frontmatter: {
        series: 'Sanctuary',
        week: 4,
        weekOf: '2026-11-05',
        title: 'A School for the Formation of the Saints',
        readings: ['Ephesians 1:15–23', 'Matthew 5:1–12'],
        reflection: 'The Church molds and shapes humans into the image of Christ.',
        source: 'Redeemer’s Sanctuary guide, week four · Fall 2026',
      },
    });
    const { frontmatter } = posted[0] as { frontmatter: Record<string, unknown[]> };
    expect(frontmatter.questions).toHaveLength(4);
    expect(frontmatter.closing).toHaveLength(3);
  });

  it('says what it could not find, and leaves what was typed where the PDF had nothing', async () => {
    const user = userEvent.setup();
    mockGroup('/api');
    reading.mockResolvedValue([
      { text: 'Friendsgiving', bold: false, size: 11, breakBefore: true },
    ]);
    render(<App />, { route: '/group/guide/new' });
    const form = await screen.findByRole('article', { name: 'Guide form' });
    await user.type(within(form).getByRole('textbox', { name: 'Reflection' }), 'Kept.');
    await user.upload(within(form).getByLabelText('The week’s PDF'), pdf('notes.pdf'));
    expect(await within(form).findByText('No readings were found.')).toBeInTheDocument();
    expect(within(form).getByRole('textbox', { name: 'Reflection' })).toHaveValue('Kept.');
    expect(within(form).getByRole('textbox', { name: 'Series' })).toHaveValue('Sanctuary');
  });

  it('says so when the file is a scan, or not a PDF at all', async () => {
    const user = userEvent.setup();
    mockGroup('/api');
    reading.mockResolvedValueOnce([]);
    render(<App />, { route: '/group/guide/new' });
    const form = await screen.findByRole('article', { name: 'Guide form' });
    await user.upload(within(form).getByLabelText('The week’s PDF'), pdf('scan.pdf'));
    expect(await within(form).findByRole('alert')).toHaveTextContent('no text in it');
    reading.mockRejectedValueOnce(new Error('Invalid PDF structure'));
    await user.upload(within(form).getByLabelText('The week’s PDF'), pdf('broken.pdf'));
    await waitFor(() =>
      expect(within(form).getByRole('alert')).toHaveTextContent('could not be read as a PDF'),
    );
  });
});
