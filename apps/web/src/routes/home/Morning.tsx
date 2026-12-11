import { displayReference } from '@the-keep/shared';
import { Link } from 'react-router';
import { useApi } from '@/api/context';
import { passageProblem, usePassageThrough } from '@/api/passages';
import { PassageCredit, PassageParagraphs } from '@/components/PassageText';
import { TranslationSelect } from '@/components/TranslationSelect';
import {
  COMMONPLACE,
  type KeptQuote,
  type KeptVerse,
  MORNING_TRANSLATION,
  quotePath,
  versePath,
} from '@/lib/commonplace';
import { dayHeading } from '@/lib/dates';
import { useTranslation } from '@/lib/translation';

/** A passage this short is set a size up; a longer one reads at the reading size. */
export const LEAD_CHARACTERS = 420;

export interface MorningProps {
  /** The calendar date the page is for. */
  date: string;
  /** The day's passage; null when none is kept; undefined while the collection loads. */
  verse: KeptVerse | null | undefined;
  /** The day's quote, likewise. */
  quote: KeptQuote | null | undefined;
}

const quietLink = 'underline decoration-border-strong underline-offset-[3px] hover:text-text';

/**
 * A page, not a dashboard (docs/DESIGN-VALUES.md "The morning page"): one column, the
 * reading measure, read top to bottom. The day; a passage of Scripture, the only accented
 * element; a quote. Each is the day's draw from the commonplace book, made by the date in
 * code (lib/daily.ts): nothing writes this page and nothing on it asks to be done. Never
 * counts, badges, an inbox, streaks, progress, red, a greeting, or urgency; and no "another"
 * button, because the page is the same all day on purpose.
 *
 * The passage is kept as a reference and fetched in the translation the device has chosen
 * ("Read in", in sight under it). When no source can serve it the reference still stands
 * with a line saying so: the reference is enough to open the book on the shelf.
 */
export function Morning({ date, verse, quote }: MorningProps) {
  const heading = dayHeading(date);
  const empty = verse === null && quote === null;
  return (
    <article className="mx-auto grid max-w-[42rem] gap-10" aria-label="Morning">
      <header>
        <p className="eyebrow">{heading.weekday}</p>
        <h1 className="page-title mt-1">{heading.date}</h1>
      </header>

      {empty ? (
        <p className="reading text-muted italic">
          Nothing is kept yet. Add{' '}
          <Link to={versePath()} className={quietLink}>
            a passage
          </Link>{' '}
          or{' '}
          <Link to={quotePath()} className={quietLink}>
            a quote
          </Link>{' '}
          and one of each will be here every morning.
        </p>
      ) : (
        <>
          {verse && <Passage verse={verse} />}
          {verse === null && (
            <p className="reading text-muted italic">
              No Scripture is kept yet.{' '}
              <Link to={versePath()} className={quietLink}>
                Add a passage
              </Link>
              .
            </p>
          )}
          {quote && <Quote quote={quote} />}
          {quote === null && (
            <p className="reading text-muted italic">
              No quotes are kept yet.{' '}
              <Link to={quotePath()} className={quietLink}>
                Add a quote
              </Link>
              .
            </p>
          )}
        </>
      )}

      {(verse !== undefined || quote !== undefined) && !empty && (
        <footer className="text-[13px] text-muted">
          Drawn for today from the{' '}
          <Link to={COMMONPLACE} className={quietLink}>
            commonplace book
          </Link>
          .
        </footer>
      )}
    </article>
  );
}

/** The day's passage: its reference as the page's one accent, the text, and "Read in". */
function Passage({ verse }: { verse: KeptVerse }) {
  const api = useApi();
  const [translation, setTranslation] = useTranslation(MORNING_TRANSLATION);
  const reference = verse.item.reference;
  const passage = usePassageThrough(api, '/api', reference, translation);
  const lead =
    passage.data !== undefined &&
    passage.data.verses.reduce((n, v) => n + v.text.length, 0) <= LEAD_CHARACTERS;
  return (
    <section
      aria-labelledby="passage-heading"
      className="rounded-lg border border-border bg-surface px-5 py-6 sm:px-7 sm:py-7"
    >
      <h2 id="passage-heading" className="eyebrow text-accent">
        {displayReference(reference)}
      </h2>
      <div className="mt-4" aria-busy={passage.isPending}>
        {passage.isPending ? (
          <p className="reading text-muted italic">Finding the passage…</p>
        ) : passage.isError ? (
          <p className="reading text-muted italic">{passageProblem(passage.error, reference)}</p>
        ) : (
          <>
            <PassageParagraphs
              verses={passage.data.verses}
              lead={lead}
              className="mt-4 first:mt-0"
            />
            <PassageCredit passage={passage.data} asked={translation} />
          </>
        )}
      </div>
      {verse.note && <Note>{verse.note}</Note>}
      <TranslationSelect value={translation} onChange={setTranslation} className="mt-5 -mb-2" />
    </section>
  );
}

/** The day's quote: the words at the reading size, signed underneath. */
function Quote({ quote }: { quote: KeptQuote }) {
  const { text, author, source } = quote.item;
  return (
    <section aria-label="Quote">
      <figure>
        <blockquote className="reading whitespace-pre-line">{text}</blockquote>
        {(author || source) && (
          <figcaption className="mt-3 text-[15px] text-muted">
            {author}
            {author && source ? ', ' : ''}
            {source && <cite className="italic">{source}</cite>}
          </figcaption>
        )}
      </figure>
      {quote.note && <Note>{quote.note}</Note>}
    </section>
  );
}

/** Why it was kept: an aside, so italic (docs/DESIGN-VALUES.md "Type"). */
function Note({ children }: { children: string }) {
  return (
    <p className="mt-4 text-[15px] leading-relaxed whitespace-pre-line text-muted italic">
      {children}
    </p>
  );
}
