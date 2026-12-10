/**
 * The text of a PDF as lines, read in the browser with pdf.js: the file never leaves the
 * device. A line keeps what a reader of the page would use to tell its parts apart
 * (whether it is set in bold, its size, whether white space stands above it), which is
 * all `group/guide-import.ts` needs to find the week's guide in Redeemer's printed one.
 * One column is assumed: lines are ordered down the page, then left to right.
 */
export interface PdfLine {
  text: string;
  /** Most of the line's letters are in a bold face. */
  bold: boolean;
  /** Type size in points. */
  size: number;
  /** More white space above than the body's own leading: a new paragraph. */
  breakBefore: boolean;
}

/** The little of pdf.js this file touches, so a test can hand in the Node build. */
interface TextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
  fontName: string;
}
interface PdfPage {
  getTextContent(): Promise<{ items: unknown[] }>;
  getOperatorList(): Promise<unknown>;
  commonObjs: { get(id: string): unknown };
}
export interface PdfJs {
  getDocument(source: { data: Uint8Array; fontExtraProperties: boolean }): {
    promise: Promise<{ numPages: number; getPage(n: number): Promise<PdfPage> }>;
    destroy(): Promise<void>;
  };
}

const boldFace = /bold|black|heavy|demi/i;

/**
 * A ligature the font gives no Unicode for arrives as a private-use character. Adobe
 * Caslon's "Th" is the one Redeemer's guide prints ("Thy kingdom come"), and it only ever
 * opens a word; any other is dropped rather than shown as a box.
 */
const privateTh = /(?<![A-Za-z])[\uE000-\uF8FF](?=[a-z])/g;
const privateUse = /[\uE000-\uF8FF]/g;

interface Run {
  str: string;
  x: number;
  y: number;
  width: number;
  size: number;
  bold: boolean;
}
interface Row {
  page: number;
  y: number;
  size: number;
  runs: Run[];
}

/** Whether a pdf.js font id names a bold face; false when the page never loaded it. */
function isBold(page: PdfPage, fontName: string, seen: Map<string, boolean>): boolean {
  const known = seen.get(fontName);
  if (known !== undefined) return known;
  let bold = false;
  try {
    const font = page.commonObjs.get(fontName) as { name?: string; bold?: boolean } | null;
    bold = Boolean(font?.bold) || boldFace.test(font?.name ?? '');
  } catch {
    bold = false;
  }
  seen.set(fontName, bold);
  return bold;
}

function rowText(row: Row): string {
  const runs = [...row.runs].sort((a, b) => a.x - b.x);
  let text = '';
  let end = 0;
  for (const run of runs) {
    const gap = run.x - end;
    if (text && gap > run.size * 0.15 && !text.endsWith(' ') && !run.str.startsWith(' '))
      text += ' ';
    text += run.str;
    end = run.x + run.width;
  }
  return text.replace(privateTh, 'Th').replace(privateUse, '').replace(/\s+/g, ' ').trim();
}

/** The space from the line above, in lines of the larger of the two sizes. */
const pitch = (above: Row, here: Row) => (above.y - here.y) / Math.max(above.size, here.size, 1);

/**
 * The body's own leading: the lower quartile of every line's pitch, since wrapped lines
 * sit closest and a page of short prayers has more paragraph gaps than wraps.
 */
function leadingOf(pitches: number[]): number {
  if (pitches.length === 0) return 1.2;
  const sorted = [...pitches].sort((a, b) => a - b);
  return Math.min(Math.max(sorted[Math.floor(sorted.length / 4)]!, 1), 1.6);
}

export async function linesFromPdf(pdfjs: PdfJs, data: Uint8Array): Promise<PdfLine[]> {
  const task = pdfjs.getDocument({ data, fontExtraProperties: true });
  const doc = await task.promise;
  const rows: Row[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      // Fonts are only named once the page's drawing has been read.
      await page.getOperatorList().catch(() => undefined);
      const seen = new Map<string, boolean>();
      const runs: Run[] = [];
      for (const raw of content.items) {
        const item = raw as Partial<TextItem>;
        if (!item.str || !item.transform) continue;
        runs.push({
          str: item.str,
          x: item.transform[4] ?? 0,
          y: item.transform[5] ?? 0,
          width: item.width ?? 0,
          size: item.height || Math.abs(item.transform[3] ?? 0),
          bold: isBold(page, item.fontName ?? '', seen),
        });
      }
      runs.sort((a, b) => b.y - a.y || a.x - b.x);
      let row: Row | undefined;
      for (const run of runs) {
        if (!row || Math.abs(row.y - run.y) > Math.max(row.size, run.size) * 0.6) {
          row = { page: n, y: run.y, size: run.size, runs: [] };
          rows.push(row);
        }
        row.runs.push(run);
        if (run.str.trim()) row.size = Math.max(row.size, run.size);
      }
    }
  } finally {
    await task.destroy();
  }

  const printed = rows
    .map((row) => ({ row, text: rowText(row) }))
    .filter(({ text }) => text.length > 0);
  const pitches: number[] = [];
  for (let i = 1; i < printed.length; i++) {
    const [above, here] = [printed[i - 1]!.row, printed[i]!.row];
    if (above.page === here.page) pitches.push(pitch(above, here));
  }
  const leading = leadingOf(pitches);

  return printed.map(({ row, text }, i) => {
    const above = printed[i - 1];
    const letters = row.runs.reduce((sum, run) => sum + run.str.trim().length, 0);
    const boldLetters = row.runs.reduce(
      (sum, run) => sum + (run.bold ? run.str.trim().length : 0),
      0,
    );
    let breakBefore = true;
    if (above && above.row.page === row.page) breakBefore = pitch(above.row, row) > leading * 1.3;
    else if (above) breakBefore = /[.!?:”"’)\]}]$/.test(above.text);
    return {
      text,
      bold: letters > 0 && boldLetters / letters >= 0.6,
      size: Math.round(row.size * 10) / 10,
      breakBefore,
    };
  });
}

/** The lines of a PDF a person picked. pdf.js loads only when one is. */
export async function readPdfLines(file: Blob): Promise<PdfLine[]> {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return linesFromPdf(pdfjs as unknown as PdfJs, new Uint8Array(await file.arrayBuffer()));
}
