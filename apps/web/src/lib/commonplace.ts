import {
  type DocumentWithVersion,
  LIST_DOCUMENTS_MAX,
  type QuoteFrontmatter,
  quoteFrontmatterSchema,
  type Translation,
  type VerseFrontmatter,
  verseFrontmatterSchema,
} from '@the-keep/shared';
import { useDocuments } from '@/api/documents';
import { drawFor } from '@/lib/daily';
import { frontmatterOf } from '@/lib/frontmatter';

/**
 * The commonplace book: the passages of Scripture and the quotes Tyler keeps, which the
 * morning page draws one of each from every day (docs/DESIGN-VALUES.md "The morning
 * page"). Both the page and the book's own screens read the collections through here.
 */
export const COMMONPLACE = '/commonplace';
export const versePath = (id?: string) =>
  id ? `${COMMONPLACE}/verses/${id}/edit` : `${COMMONPLACE}/verses/new`;
export const quotePath = (id?: string) =>
  id ? `${COMMONPLACE}/quotes/${id}/edit` : `${COMMONPLACE}/quotes/new`;

/**
 * What the morning page's passage opens in until the device chooses: the ESV, which the
 * 2019 Prayer Book prints. Decided and flagged: the group's guide keeps the liturgy's
 * default; this is Tyler's page.
 */
export const MORNING_TRANSLATION: Translation = 'esv';

const verseOf = frontmatterOf(verseFrontmatterSchema);
const quoteOf = frontmatterOf(quoteFrontmatterSchema);

/** A kept item: its document id, its frontmatter, and the note in its version body. */
export interface Kept<T> {
  id: string;
  item: T;
  note: string;
}
export type KeptVerse = Kept<VerseFrontmatter>;
export type KeptQuote = Kept<QuoteFrontmatter>;

function kept<T>(items: DocumentWithVersion[], of: (frontmatter: unknown) => T | null): Kept<T>[] {
  return items.flatMap(({ document, version }) => {
    const item = of(version.frontmatter);
    return item ? [{ id: document.id, item, note: version.body.trim() }] : [];
  });
}

/** Every kept passage, newest first. The whole collection: the day's draw needs all of it. */
export function useVerses() {
  const query = useDocuments('verse', LIST_DOCUMENTS_MAX);
  return { query, verses: query.data ? kept(query.data.items, verseOf) : [] };
}

/** Every kept quote, newest first. */
export function useQuotes() {
  const query = useDocuments('quote', LIST_DOCUMENTS_MAX);
  return { query, quotes: query.data ? kept(query.data.items, quoteOf) : [] };
}

/** The day's draw from a collection. The two collections are salted apart so they never move in step. */
export function todays<T>(items: Kept<T>[], date: string, salt: 'verse' | 'quote'): Kept<T> | null {
  return drawFor(items, date, (entry) => entry.id, salt);
}
