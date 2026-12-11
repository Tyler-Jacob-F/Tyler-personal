import { z } from 'zod';
import { formatReference, parseReference } from '../reference.js';
import { frontmatterBaseSchema } from './base.js';

/** "Philippians 4:4-9" as a page prints it: an en dash between verses. */
export function displayReference(reference: string): string {
  return reference.replace(/-/g, '–');
}

/**
 * A reference as a Bible gives it, read by the passage service's own parser and written
 * back the standard way. A book alone is refused: a kept passage names its chapter.
 */
export const verseReferenceSchema = z
  .string()
  .trim()
  .min(1, 'a reference, as a Bible gives it: "Philippians 4:8"')
  .max(80)
  .refine((ref) => /\d/.test(ref) && parseReference(ref) !== null, {
    message: 'a book, chapter and verses, as a Bible gives them: "Philippians 4:8"',
  })
  .transform((ref) => formatReference(parseReference(ref)!));

/**
 * A passage of Scripture worth keeping (docs/DESIGN-VALUES.md "The morning page"): a
 * reference and nothing else. One verse, a range, a whole psalm or two spans of a chapter
 * ("Philippians 4:8", "Romans 8:38–39", "Psalm 121", "Psalm 119:1–8, 33–40"). The text is
 * never stored: the page fetches it from the reference in the translation the device has
 * chosen, as the group's guide does, so no licensed text sits in the database and the
 * reader is not pinned to one translation. The reference is read by the same parser the
 * passage service uses and stored the standard way ("Phil 4:8" becomes "Philippians
 * 4:8"), so a reference the schema accepts is one the sources can be asked for. The title
 * defaults to the reference. The version body is an optional note on why it was kept.
 */
export const verseFrontmatterSchema = frontmatterBaseSchema
  .partial({ title: true })
  .extend({
    reference: verseReferenceSchema,
  })
  .transform((verse) => ({
    ...verse,
    title: verse.title ?? displayReference(verse.reference),
  }));
export type VerseFrontmatter = z.infer<typeof verseFrontmatterSchema>;
