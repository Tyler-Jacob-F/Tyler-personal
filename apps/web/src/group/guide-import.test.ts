// @vitest-environment node
import { DEFAULT_LITURGY } from '@the-keep/shared';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { parseGuide } from '@/group/guide-import';
import { linesFromPdf, type PdfJs, type PdfLine } from '@/lib/pdf-text';
import decSix from './fixtures/dec-6-advent.json';
import novOne from './fixtures/nov-1-sanctuary.json';
import novEight from './fixtures/nov-8-sanctuary.json';
import octTwentyFive from './fixtures/oct-25-sanctuary.json';

/**
 * The fixtures are Redeemer's own PDFs as `linesFromPdf` reads them (Fall and Advent
 * 2026). A week that reads wrong is added here first, then the parser is taught.
 */
const read = (lines: PdfLine[], fileName: string, today: string) =>
  parseGuide(lines, { liturgy: DEFAULT_LITURGY, today, fileName });

const line = (text: string, extra: Partial<PdfLine> = {}): PdfLine => ({
  text,
  bold: false,
  size: 11,
  breakBefore: false,
  ...extra,
});
const para = (text: string, extra: Partial<PdfLine> = {}) =>
  line(text, { breakBefore: true, ...extra });
const head = (text: string) => para(text, { bold: true, size: 13 });

const glory: { voice: 'leader' | 'people'; text: string }[] = [
  {
    voice: 'leader',
    text: 'Glory to God whose power, working in us, can do infinitely more than we can ask or imagine.',
  },
  {
    voice: 'people',
    text: 'Glory to him from generation to generation in the Church, and in Christ Jesus for ever and ever. Amen.',
  },
  {
    voice: 'leader',
    text: 'Almighty God, you have given us grace at this time, with one accord to make our common supplications to you; and you have promised through your well-beloved Son that when two or three are gathered together in his Name you will grant their requests: Fulfill now, O Lord, our desires and petitions as may be best for us; granting us in this world knowledge of your truth, and in the age to come life everlasting. Amen.',
  },
];

describe('parseGuide on Redeemer’s guides', () => {
  it('reads Sanctuary week four whole: the title from the second page, the Thursday from the file name, the fixed liturgy left out', () => {
    expect(read(novOne, 'Nov_1_Sanctuary_Weekly_Guide.pdf', '2026-11-02')).toEqual({
      series: 'Sanctuary',
      week: 4,
      weekOf: '2026-11-05',
      title: 'A School for the Formation of the Saints',
      opening: [
        { voice: 'leader', text: 'O God and Father of all, whom the whole heavens adore' },
        {
          voice: 'people',
          text: 'Let the whole earth also worship you, all nations obey you, all tongues confess and bless you, and men, women, and children everywhere love you and serve you in peace.',
        },
      ],
      readings: ['Ephesians 1:15–23', 'Matthew 5:1–12'],
      reflection: 'The Church molds and shapes humans into the image of Christ.',
      questions: [
        'Look at the traits described in the Matthew passage. Who is a Christian you admire because their life reflects these traits of Jesus? How do you think that person became that way?',
        'What is the difference between going to church and being formed by church?',
        'God intends for us to grow as saints together rather than alone. How have you been a part of someone else’s formation at Redeemer? How have others been a part of yours?',
        'Look again at Matthew 5:1-12. Where do you see your own formation already taking hold? Which of these do you most want God to cultivate in your life during this season?',
      ],
      closing: glory,
      source: 'Redeemer’s Sanctuary guide, week four · Fall 2026',
      missing: [],
    });
  });

  it('reads Advent week two: no reflection sentence, a closing with its own last collect, the People label printed a line low', () => {
    const guide = read(decSix, 'Dec_6_Advent_Weekly_Guide.pdf', '2026-12-10');
    expect(guide).toMatchObject({
      series: 'Advent',
      week: 2,
      weekOf: '2026-12-10',
      title: 'A Word of Comfort',
      opening: [
        { voice: 'leader', text: 'Our King and Savior now draws near.' },
        { voice: 'people', text: 'O come, let us adore him.' },
      ],
      readings: ['Isaiah 40:1–11', 'Mark 1:1–8'],
      source: 'Redeemer’s Advent 2026 guide, week two',
      missing: ['No reflection sentence was found.'],
    });
    expect(guide.reflection).toBeUndefined();
    expect(guide.questions).toHaveLength(4);
    expect(guide.questions[2]).toBe(
      'Where does the comparison of humans being like grass and flowers that wither and fade feel most true for you in this season?',
    );
    expect(guide.closing.map((said) => said.voice)).toEqual([
      'leader',
      'people',
      'leader',
      'leader',
      'people',
    ]);
    expect(guide.closing[3]!.text).toMatch(/^You sent your beloved Son .* is coming soon\.$/);
    expect(guide.closing[4]!.text).toBe('Amen. Come, Lord Jesus!');
  });

  it('reads the other weeks of the fall the same way', () => {
    const three = read(octTwentyFive, 'Oct_25_Sanctuary_Weekly_Guide.pdf', '2026-10-26');
    expect(three).toMatchObject({
      week: 3,
      weekOf: '2026-10-29',
      title: 'An Imaginarium for Worship',
      readings: ['Psalm 122', 'John 6:35–59'],
      reflection: 'The church gathers to behold the mystery of Christ',
      closing: glory,
      missing: [],
    });
    expect(three.questions).toHaveLength(5);
    const five = read(novEight, 'Nov_8_Sanctuary_Weekly_Guide.pdf', '2026-11-09');
    expect(five).toMatchObject({
      week: 5,
      weekOf: '2026-11-12',
      title: 'A Refuge for the Weary',
      readings: ['Deuteronomy 19:1–7', 'Matthew 11:25–30'],
      source: 'Redeemer’s Sanctuary guide, week five · Fall 2026',
      missing: [],
    });
    expect(five.questions).toHaveLength(4);
  });

  it('takes the year nearest today for a file name that gives none', () => {
    expect(read(novOne, 'Jan_3_Weekly_Guide.pdf', '2026-12-29').weekOf).toBe('2027-01-07');
  });
});

describe('parseGuide on a guide laid out another way', () => {
  it('takes "Leader:" and a label on its own line, bold for the people, numbered questions, a printed date', () => {
    const guide = read(
      [
        para('Epiphany', { size: 24 }),
        para('Week 2: The Light of the World', { size: 16 }),
        para('January 10, 2027'),
        head('Opening'),
        para('Leader: The Lord is my light and my salvation.'),
        line('People: Whom shall I fear?'),
        head('Readings'),
        para('Isaiah 60:1–6 and Matthew 2:1-12'),
        para('Arise, shine; for thy light is come. See Psalm 72 for more.'),
        head('Discussion Questions'),
        para('The nations come to his light.'),
        para('1) Where have you seen light this week?'),
        line('2) Who needs it?'),
        head('Closing'),
        para('Leader'),
        line('Arise, shine, for your light has come.'),
        para('And the glory of the Lord has risen upon you.', { bold: true }),
      ],
      'guide.pdf',
      '2026-12-10',
    );
    expect(guide).toEqual({
      series: 'Epiphany',
      week: 2,
      title: 'The Light of the World',
      weekOf: '2027-01-14',
      opening: [
        { voice: 'leader', text: 'The Lord is my light and my salvation.' },
        { voice: 'people', text: 'Whom shall I fear?' },
      ],
      readings: ['Isaiah 60:1–6', 'Matthew 2:1–12'],
      reflection: 'The nations come to his light.',
      questions: ['Where have you seen light this week?', 'Who needs it?'],
      closing: [
        { voice: 'leader', text: 'Arise, shine, for your light has come.' },
        { voice: 'people', text: 'And the glory of the Lord has risen upon you.' },
      ],
      source: 'Redeemer’s Epiphany guide, week two',
      missing: [],
    });
  });

  it('says what it could not find rather than guessing', () => {
    const guide = read([para('Friendsgiving'), para('No guide this week.')], 'x.pdf', '2026-11-16');
    expect(guide.opening).toEqual([]);
    expect(guide.weekOf).toBe('2026-11-19');
    expect(guide.missing).toEqual([
      'No week number was found.',
      'No date was found in the guide or its file name: the Thursday is the coming one.',
      'No opening prayer was found.',
      'No readings were found.',
      'No reflection sentence was found.',
      'No questions were found.',
      'No closing prayer was found.',
    ]);
  });
});

describe('linesFromPdf', () => {
  it('reads a PDF back into the lines it was set from: text, bold, size and paragraph breaks', async () => {
    const pdf = await PDFDocument.create();
    const regular = await pdf.embedFont(StandardFonts.TimesRoman);
    const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
    const set = novOne.slice(0, 24);
    const page = pdf.addPage([900, 800]);
    let y = 780;
    let above = 0;
    for (const row of set) {
      y -= Math.max(row.size, above) * (row.breakBefore ? 2.4 : 1.3);
      above = row.size;
      page.drawText(row.text, { x: 54, y, size: row.size, font: row.bold ? bold : regular });
    }
    const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as PdfJs;
    const lines = await linesFromPdf(pdfjs, await pdf.save());
    expect(lines.map((l) => l.text)).toEqual(set.map((l) => l.text));
    expect(lines.map((l) => l.bold)).toEqual(set.map((l) => l.bold));
    expect(lines.map((l) => l.breakBefore)).toEqual(set.map((l) => l.breakBefore));
    expect(lines[1]).toMatchObject({ text: 'SANCTUARY', size: 27 });
  });
});
