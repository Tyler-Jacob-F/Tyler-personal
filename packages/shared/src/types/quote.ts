import { z } from 'zod';
import { frontmatterBaseSchema } from './base.js';

/** How much of a quote stands in for a title: its opening words, to a word boundary. */
const TITLE_WORDS = 8;

function openingOf(text: string): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const opening = words.slice(0, TITLE_WORDS).join(' ');
  return words.length > TITLE_WORDS ? `${opening.replace(/[,;:.!?—–-]+$/, '')}…` : opening;
}

/**
 * A quote worth keeping (docs/DESIGN-VALUES.md "The morning page"): the words, who said
 * them, and where. The morning page draws one a day by date, in code; nothing writes the
 * day's choice. `text` is the quote as plain prose with its own line breaks (a stanza
 * keeps them); `author` is left out for a proverb or an unknown hand; `source` is the
 * work, with a year when it helps ("Mere Christianity, 1952"). The title defaults from the
 * author and the opening words so no one has to name a quote. The version body is an
 * optional note on why it was kept.
 */
export const quoteFrontmatterSchema = frontmatterBaseSchema
  .partial({ title: true })
  .extend({
    text: z.string().trim().min(1).max(2000),
    author: z.string().trim().min(1).max(120).optional(),
    source: z.string().trim().min(1).max(200).optional(),
  })
  .transform((quote) => ({
    ...quote,
    title:
      quote.title ??
      (quote.author ? `${quote.author}: ${openingOf(quote.text)}` : openingOf(quote.text)).slice(
        0,
        200,
      ),
  }));
export type QuoteFrontmatter = z.infer<typeof quoteFrontmatterSchema>;
