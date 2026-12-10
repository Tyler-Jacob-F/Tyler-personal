import type { LiturgyFrontmatter, VoiceLine } from '@the-keep/shared';
import { nextWeekday } from '@/lib/dates';
import type { PdfLine } from '@/lib/pdf-text';

/**
 * Redeemer's printed guide, read into the seven fields of the guide form
 * (docs/phases/04-group.md "The guide from its PDF"). Rules, not a model: the guide is
 * laid out the same way every week, so its headings split it into sections and each
 * section has one shape. What repeats every week is recognised against the group's own
 * liturgy and left out, as the form asks. Nothing here saves: the result fills the form,
 * and `missing` says what a person should look at before they do.
 *
 * To teach it a new heading, add the word to `headings`. To teach it a new week, add the
 * PDF's lines to `guide-import.test.ts` first.
 */
export interface ImportedGuide {
  series?: string;
  week?: number;
  weekOf: string;
  title?: string;
  opening: VoiceLine[];
  readings: string[];
  reflection?: string;
  questions: string[];
  closing: VoiceLine[];
  source?: string;
  /** What the form should say was not found or was guessed, a sentence each. */
  missing: string[];
}

type Section = 'opening' | 'table' | 'before' | 'readings' | 'reflection' | 'questions' | 'closing';

/** A heading as printed, lowercased, without punctuation. */
const headings: [Section, RegExp][] = [
  ['opening', /^(the )?(opening( prayers?| liturgy)?|call to worship|gathering( prayer)?)$/],
  ['table', /^(the )?(table( fellowship)?|fellowship|meal|dinner)$/],
  ['before', /^(before the reading( of scripture)?|prayer (for|of) illumination|collect)$/],
  ['readings', /^(the )?(holy )?(scriptures?( readings?)?|readings?|passages?|the word|word)$/],
  ['reflection', /^(the )?(reflection|reflect|big idea|main idea|theme)$/],
  [
    'questions',
    /^((discussion|reflection|group) )?(questions?( for (discussion|reflection))?|discussion|discuss)$/,
  ],
  ['closing', /^(the )?(closing( prayers?| liturgy)?|prayers?|sending|dismissal)$/],
];

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const letters = (text: string) => text.toLowerCase().replace(/[^a-z]+/g, '');

/**
 * The section a line opens, and any words printed after the heading on the same line
 * ("REFLECTION: The Church molds…"). A heading is set apart from the body: in capitals,
 * larger, or bold.
 */
function headingOf(line: PdfLine, bodySize: number): { section: Section; rest: string } | null {
  const split = /^([^:·|–—]{3,40})\s*[:·|–—]\s*(.+)$/.exec(line.text);
  const head = split ? split[1]! : line.text;
  if (!(line.size > bodySize || line.bold || !/[a-z]/.test(head))) return null;
  for (const [section, pattern] of headings) {
    if (pattern.test(plain(line.text))) return { section, rest: '' };
    if (split && pattern.test(plain(head))) return { section, rest: split[2]!.trim() };
  }
  return null;
}

// ---------- the top of the page: series, week, title, date ----------

const numberWords = [
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
];

const weekLine = /^(.*?)[\s·|:,–—-]*\bweek\s+(\d{1,2}|[a-z]+)\b[\s·|:,–—-]*(.*)$/i;

function weekNumber(word: string): number | undefined {
  const n = /^\d+$/.test(word) ? Number(word) : numberWords.indexOf(word.toLowerCase()) + 1;
  return n >= 1 && n <= 99 ? n : undefined;
}

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const monthDate =
  /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:uary|ruary|ch|il|e|y|ust|t|tember|ober|ember)?\b\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4}))?/i;
const slashDate = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/;

const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** A date printed on a line, as a calendar date near `today` when no year is given. */
function dateIn(text: string, today: string): string | null {
  let month: number, dayOfMonth: number, year: number | undefined;
  const named = monthDate.exec(text);
  const slashed = named ? null : slashDate.exec(text);
  if (named) {
    month = months.indexOf(named[1]!.toLowerCase()) + 1;
    dayOfMonth = Number(named[2]);
    year = named[3] ? Number(named[3]) : undefined;
  } else if (slashed) {
    month = Number(slashed[1]);
    dayOfMonth = Number(slashed[2]);
    year = slashed[3] ? Number(slashed[3]) % 100 : undefined;
    if (year !== undefined) year += 2000;
  } else return null;
  if (month < 1 || month > 12 || dayOfMonth < 1 || dayOfMonth > 31) return null;
  if (year !== undefined) return iso(year, month, dayOfMonth);
  // No year: the one that puts the date closest to today.
  const thisYear = Number(today.slice(0, 4));
  const distance = (y: number) =>
    Math.abs(Date.parse(iso(y, month, dayOfMonth)) - Date.parse(today));
  const best = [thisYear - 1, thisYear, thisYear + 1].reduce((a, b) =>
    distance(b) < distance(a) ? b : a,
  );
  return iso(best, month, dayOfMonth);
}

const THURSDAY = 4;

// ---------- what repeats every week ----------

type Fixed = Pick<
  LiturgyFrontmatter,
  'table' | 'beforeReading' | 'songbook' | 'lordsPrayer' | 'closing'
>;

/** Whether a paragraph is one of the liturgy's own, whole or a piece of it. */
function fixedTest(liturgy: Fixed): (text: string) => boolean {
  const pieces = [
    liturgy.table,
    liturgy.beforeReading,
    liturgy.songbook,
    liturgy.lordsPrayer,
    liturgy.closing,
  ].map(letters);
  return (text) => {
    const mine = letters(text);
    if (mine.length < 12) return false;
    if (/^ourfather(who|which)artinheaven/.test(mine)) return true;
    return pieces.some(
      (piece) => mine.startsWith(piece.slice(0, 30)) || (mine.length >= 20 && piece.includes(mine)),
    );
  };
}

// ---------- sections ----------

/** Lines to paragraphs: a new one where the page leaves space, or where `starts` says. */
function paragraphs(
  lines: PdfLine[],
  starts: (line: PdfLine, above: PdfLine) => boolean = () => false,
): PdfLine[][] {
  const out: PdfLine[][] = [];
  lines.forEach((line, i) => {
    const above = lines[i - 1];
    if (!above || line.breakBefore || starts(line, above)) out.push([]);
    out.at(-1)!.push(line);
  });
  return out;
}

const joined = (lines: PdfLine[]) =>
  lines
    .map((line) => line.text)
    .join(' ')
    .replace(/(\w)- (\w)/g, '$1-$2')
    .replace(/\s+/g, ' ')
    .trim();

/** "Leader:" or "People:", or the guide's own label column, which prints no colon. */
const voiceLabel =
  /^(?:(?:(leader|l)|(people|all|everyone|together|p))\s*:\s*|(?:(Leader)|(People))\s+(?=\S))/i;
const bareLabel = /^(?:(leader)|(people|all|everyone|together))$/i;

/**
 * A responsive prayer. A printed "Leader:" or "People:" names the voice; without one, bold
 * is the people's, as the guide and the page both set it. A collect is one leader line.
 */
function voices(lines: PdfLine[], isFixed: (text: string) => boolean): VoiceLine[] {
  const out: VoiceLine[] = [];
  let labelled: VoiceLine['voice'] | null = null;
  const blocks = paragraphs(
    lines,
    (line, above) =>
      voiceLabel.test(line.text) ||
      bareLabel.test(line.text) ||
      bareLabel.test(above.text) ||
      line.bold !== above.bold,
  );
  for (const block of blocks) {
    const first = block[0]!;
    const bare = bareLabel.exec(first.text);
    if (bare && block.length === 1) {
      labelled = bare[1] ? 'leader' : 'people';
      continue;
    }
    const label = voiceLabel.exec(first.text);
    const text = joined(block).replace(voiceLabel, '').trim();
    if (!text || isFixed(text)) {
      labelled = null;
      continue;
    }
    const voice = label
      ? (label[1] ?? label[3])
        ? 'leader'
        : 'people'
      : (labelled ?? (first.bold ? 'people' : 'leader'));
    labelled = null;
    out.push({ voice, text });
  }
  return out;
}

const books =
  'Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|Samuel|Kings|Chronicles|Ezra|Nehemiah|Esther|Job|Psalms?|Proverbs|Ecclesiastes|Song of (?:Songs|Solomon)|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|Corinthians|Galatians|Ephesians|Philippians|Colossians|Thessalonians|Timothy|Titus|Philemon|Hebrews|James|Peter|Jude|Revelation';
const reference = new RegExp(
  `(?:[1-3]|I{1,3})?\\s?(?:${books})\\s+\\d+(?:[:.]\\d+)?(?:\\s?[–—-]\\s?\\d+(?:[:.]\\d+)?)?(?:,\\s?\\d+(?:\\s?[–—-]\\s?\\d+)?)*`,
  'g',
);

/** The references on a line that holds nothing else: a reading's own text is not a list. */
function references(text: string): string[] {
  const found = text.match(reference) ?? [];
  const rest = plain(text.replace(reference, ' ')).replace(
    /\b(and|or|read|readings?|scriptures?|the|from)\b/g,
    '',
  );
  if (found.length === 0 || rest.trim()) return [];
  return found.map((ref) =>
    ref
      .trim()
      .replace(/\s?[–—-]\s?(?=\d)/g, '–')
      .replace(/(\d)\.(\d)/g, '$1:$2'),
  );
}

const numbered = /^(?:\(?\d{1,2}[.)]|[•●◦▪■*])\s+/;

/** Prose, then numbered questions: the sentence over them and the questions themselves. */
function reflectionAndQuestions(lines: PdfLine[], isFixed: (text: string) => boolean) {
  const blocks = paragraphs(lines, (line) => numbered.test(line.text));
  const prose: string[] = [];
  const questions: string[] = [];
  let inQuestions = false;
  for (const block of blocks) {
    const text = joined(block);
    if (isFixed(text)) continue;
    if (numbered.test(text)) {
      inQuestions = true;
      questions.push(text.replace(numbered, ''));
    } else if (inQuestions) questions[questions.length - 1] += ` ${text}`;
    else prose.push(text);
  }
  return { prose, questions };
}

const pageFurniture = /^(page\s+)?\d{1,3}(\s+of\s+\d{1,3})?$/i;

/** The size most of the words are set in. */
function bodySizeOf(lines: PdfLine[]): number {
  const weight = new Map<number, number>();
  for (const line of lines) weight.set(line.size, (weight.get(line.size) ?? 0) + line.text.length);
  return [...weight].reduce((a, b) => (b[1] > a[1] ? b : a), [0, 0])[0];
}

/** "SANCTUARY" and "ADVENT 2026" as the eyebrow says them: Sanctuary, Advent. */
const titled = (text: string) =>
  /[a-z]/.test(text) ? text : text.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

export function parseGuide(
  lines: PdfLine[],
  { liturgy, today, fileName = '' }: { liturgy: Fixed; today: string; fileName?: string },
): ImportedGuide {
  const isFixed = fixedTest(liturgy);
  const bodySize = bodySizeOf(lines);
  // The masthead and the footer repeat on every page, in the middle of whatever runs over.
  const masthead = lines.filter((line) => line.size >= bodySize * 1.3);
  const footers = lines.filter((line) => line.size <= bodySize * 0.8);
  const body = lines.filter(
    (line) => !pageFurniture.test(line.text) && !masthead.includes(line) && !footers.includes(line),
  );

  const top: PdfLine[] = [];
  const sections = new Map<Section, PdfLine[]>();
  let into = top;
  for (const line of body) {
    const heading = headingOf(line, bodySize);
    if (!heading) {
      into.push(line);
      continue;
    }
    into = sections.get(heading.section) ?? [];
    sections.set(heading.section, into);
    if (heading.rest) into.push({ ...line, text: heading.rest, bold: false, breakBefore: true });
  }
  const section = (name: Section) => sections.get(name) ?? [];

  // Series, week and title: from the masthead, or from the top of a guide that has none.
  let series: string | undefined;
  let week: number | undefined;
  let title: string | undefined;
  const titles: PdfLine[] = [];
  for (const line of masthead.length > 0 ? masthead : top) {
    const weekly = weekLine.exec(line.text);
    const n = weekly ? weekNumber(weekly[2]!) : undefined;
    if (weekly && n) {
      week ??= n;
      const before = weekly[1]!.trim();
      const after = weekly[3]!.trim();
      if (before && !dateIn(before, today)) series ??= before;
      if (after && !dateIn(after, today)) title ??= after;
    } else if (!dateIn(line.text, today) && !isFixed(line.text)) titles.push(line);
  }
  const named = [...new Set(titles.map((line) => line.text))];
  if (title) series ??= named[0];
  else if (named.length > 0) {
    const size = Math.max(...titles.map((line) => line.size));
    const largest = [...new Set(titles.filter((line) => line.size === size).map((l) => l.text))];
    // A masthead and a title of one size: the series is printed first.
    if (!series && largest.length > 1 && largest.length === named.length) series = largest.shift();
    title = largest.join(' ');
    series ??= named.find((text) => !largest.includes(text) && text.length <= 40);
  }
  if (series) series = titled(series.replace(/[\s,·|–—-]*\b(19|20)\d{2}$/, '').trim()) || undefined;

  // The season is the footer's: "FALL 2026 | SANCTUARY", "ADVENT 2026".
  const season = footers
    .flatMap((line) => line.text.replace(/redeemer.*$/i, '').split(/[|·]/))
    .map((part) => titled(part.trim()))
    .find((part) => /\b(19|20)\d{2}\b/.test(part));

  const printedDate =
    [...top, ...masthead, ...footers].map((line) => dateIn(line.text, today)).find(Boolean) ??
    dateIn(fileName.replace(/[_-]+/g, ' '), today);

  const reflective = reflectionAndQuestions(
    [...section('reflection'), ...section('questions')],
    isFixed,
  );
  const readings = [...section('before'), ...section('readings'), ...section('table')].flatMap(
    (line) => references(line.text),
  );
  const guide: ImportedGuide = {
    series,
    week,
    weekOf: nextWeekday(printedDate ?? today, THURSDAY),
    title,
    opening: voices(section('opening'), isFixed),
    readings: [...new Set(readings)],
    reflection: reflective.prose.join(' ') || undefined,
    questions: reflective.questions,
    closing: voices(section('closing'), isFixed),
    missing: [],
  };
  if (series && week && week <= numberWords.length) {
    const said = `week ${numberWords[week - 1]}`;
    guide.source = !season
      ? `Redeemer’s ${series} guide, ${said}`
      : season.toLowerCase().startsWith(series.toLowerCase())
        ? `Redeemer’s ${season} guide, ${said}`
        : `Redeemer’s ${series} guide, ${said} · ${season}`;
  }

  const missing = guide.missing;
  if (!title) missing.push('No title was found.');
  if (!week) missing.push('No week number was found.');
  if (!printedDate)
    missing.push(
      'No date was found in the guide or its file name: the Thursday is the coming one.',
    );
  if (guide.opening.length === 0) missing.push('No opening prayer was found.');
  if (guide.readings.length === 0) missing.push('No readings were found.');
  if (!guide.reflection) missing.push('No reflection sentence was found.');
  if (guide.questions.length === 0) missing.push('No questions were found.');
  if (guide.closing.length === 0) missing.push('No closing prayer was found.');
  if (guide.opening.length > 1 && guide.opening.every((line) => line.voice === 'leader'))
    missing.push('Every line of the opening prayer came out as the Leader’s: mark the People’s.');
  return guide;
}
