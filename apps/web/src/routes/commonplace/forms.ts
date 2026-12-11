import { type QuoteFrontmatter, verseReferenceSchema } from '@the-keep/shared';
import { z } from 'zod';

/**
 * The forms' view of the two shared schemas: every field arrives as input text, a blank
 * optional field leaves the frontmatter, and the note is the version body.
 */
const optionalLine = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `At most ${max} characters.`)
    .transform((text) => (text === '' ? undefined : text));

const note = z.string().trim().max(2000, 'At most 2000 characters.');

export const verseFormSchema = z.object({ reference: verseReferenceSchema, note });
export type VerseFormInput = z.input<typeof verseFormSchema>;
export type VerseFormOutput = z.output<typeof verseFormSchema>;
export const emptyVerse: VerseFormInput = { reference: '', note: '' };

export const quoteFormSchema = z.object({
  text: z.string().trim().min(1, 'The words themselves.').max(2000, 'At most 2000 characters.'),
  author: optionalLine(120),
  source: optionalLine(200),
  note,
});
export type QuoteFormInput = z.input<typeof quoteFormSchema>;
export type QuoteFormOutput = z.output<typeof quoteFormSchema>;
export const emptyQuote: QuoteFormInput = { text: '', author: '', source: '', note: '' };

export function quoteValues(quote: QuoteFrontmatter, body: string): QuoteFormInput {
  return {
    text: quote.text,
    author: quote.author ?? '',
    source: quote.source ?? '',
    note: body,
  };
}
