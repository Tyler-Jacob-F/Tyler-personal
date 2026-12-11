import { QueryError } from '@/components/QueryState';
import { todays, useQuotes, useVerses } from '@/lib/commonplace';
import { todayIso } from '@/lib/dates';
import { Morning } from '@/routes/home/Morning';

/**
 * The logged-in home is the morning page: the date, and the day's draw from each of the
 * two collections in the commonplace book. Nothing writes the page; the date chooses.
 */
export function Home() {
  const today = todayIso();
  const { query: verseQuery, verses } = useVerses();
  const { query: quoteQuery, quotes } = useQuotes();
  if (verseQuery.isError || quoteQuery.isError)
    return <QueryError queries={[verseQuery, quoteQuery]} />;
  return (
    <Morning
      date={today}
      // Undefined while a collection loads: the date stands alone rather than a spinner.
      verse={verseQuery.isPending ? undefined : todays(verses, today, 'verse')}
      quote={quoteQuery.isPending ? undefined : todays(quotes, today, 'quote')}
    />
  );
}
