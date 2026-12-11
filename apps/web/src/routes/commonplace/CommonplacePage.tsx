import { displayReference } from '@the-keep/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Loading, QueryError } from '@/components/QueryState';
import { Button } from '@/components/ui/button';
import { focusRing } from '@/components/ui/styles';
import { type Kept, quotePath, todays, useQuotes, useVerses, versePath } from '@/lib/commonplace';
import { todayIso } from '@/lib/dates';
import { anyPending } from '@/lib/queries';
import { cn } from '@/lib/utils';

/**
 * The commonplace book: every passage and quote kept, the two collections the morning
 * page draws from. A list with hairlines, not cards (docs/DESIGN-VALUES.md "Screens"):
 * each row opens its editor, and the one on the morning page today says so. No counts.
 */
export function CommonplacePage() {
  const today = todayIso();
  const { query: verseQuery, verses } = useVerses();
  const { query: quoteQuery, quotes } = useQuotes();
  const queries = [verseQuery, quoteQuery];
  if (verseQuery.isError || quoteQuery.isError) return <QueryError queries={queries} />;
  if (anyPending(queries)) return <Loading />;
  const verseToday = todays(verses, today, 'verse')?.id;
  const quoteToday = todays(quotes, today, 'quote')?.id;

  return (
    <div className="mx-auto grid w-full max-w-[42rem] gap-10">
      <header>
        <h1 className="page-title">Commonplace</h1>
        <p className="reading mt-3 text-muted italic">
          Passages and quotes worth keeping. The morning page draws one of each, by the date, every
          day.
        </p>
      </header>

      <Collection
        id="scripture"
        title="Scripture"
        add={{ to: versePath(), label: 'Add a passage' }}
        empty="No passages yet."
      >
        {verses.map((verse) => (
          <Row
            key={verse.id}
            to={versePath(verse.id)}
            today={verse.id === verseToday}
            entry={verse}
          >
            <span className="font-serif text-[19px] text-text-strong">
              {displayReference(verse.item.reference)}
            </span>
          </Row>
        ))}
      </Collection>

      <Collection
        id="quotes"
        title="Quotes"
        add={{ to: quotePath(), label: 'Add a quote' }}
        empty="No quotes yet."
      >
        {quotes.map((quote) => (
          <Row
            key={quote.id}
            to={quotePath(quote.id)}
            today={quote.id === quoteToday}
            entry={quote}
          >
            <span className="line-clamp-2 font-serif text-[17px] leading-snug text-text-strong">
              {quote.item.text}
            </span>
            {(quote.item.author || quote.item.source) && (
              <span className="mt-1 block text-[13px] text-muted">
                {[quote.item.author, quote.item.source].filter(Boolean).join(', ')}
              </span>
            )}
          </Row>
        ))}
      </Collection>
    </div>
  );
}

function Collection({
  id,
  title,
  add,
  empty,
  children,
}: {
  id: string;
  title: string;
  add: { to: string; label: string };
  empty: string;
  children: ReactNode[];
}) {
  return (
    <section aria-labelledby={`${id}-heading`}>
      <div className="flex items-center justify-between gap-3 border-b border-border pb-1">
        <h2 id={`${id}-heading`} className="eyebrow">
          {title}
        </h2>
        <Button asChild variant="ghost" size="sm" className="-mr-3 text-muted">
          <Link to={add.to}>{add.label}</Link>
        </Button>
      </div>
      {children.length === 0 ? (
        <p className="mt-4 text-[15px] text-muted italic">{empty}</p>
      ) : (
        <ul className="divide-y divide-border">{children}</ul>
      )}
    </section>
  );
}

/** One kept item: the whole row is the link to its editor; "Today" marks the day's draw. */
function Row({
  to,
  today,
  entry,
  children,
}: {
  to: string;
  today: boolean;
  entry: Kept<unknown>;
  children: ReactNode;
}) {
  return (
    <li>
      <Link
        to={to}
        className={cn(
          'flex min-h-11 items-baseline justify-between gap-4 py-3 hover:bg-surface',
          focusRing,
        )}
      >
        <span className="min-w-0">
          {children}
          {entry.note && (
            <span className="mt-1 line-clamp-1 block text-[13px] text-muted italic">
              {entry.note}
            </span>
          )}
        </span>
        {today && <span className="shrink-0 text-[13px] text-muted">Today</span>}
      </Link>
    </li>
  );
}
