import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { Gatehouse } from '@/components/Gatehouse';
import { Button } from '@/components/ui/button';
import { COMMAND_ID, GATEHOUSE_PATH } from '@/lib/gatehouse';
import { close, dismiss, touch, useEpisode, watchEpisodes } from '@/lib/gatehouse-episode';
import { greet } from '@/lib/gatehouse-session';
import { CHROME, TITLE } from '@/lib/gatehouse-world';

/**
 * The loading screen (docs/DESIGN-VALUES.md "The gatehouse"). Mounted once, above every
 * route. When any `Loading` has been on screen for a second and a half it opens the
 * gatehouse over the page, like the Wheel: everything loud lives in this overlay and
 * nothing of it leaks into a page. It opens on a title screen that says a page is loading;
 * past that it is a room to play in, with the house heard waking a line at a time.
 * A player who has not touched anything is let through after a beat; one who has stays
 * until they leave. Escape or "Skip" puts it away at any time, and the page under it has
 * been loading all along. When and what is decided in lib/gatehouse-episode.ts; this draws
 * it, and owns the one shortcut: a backtick opens `/gatehouse`.
 */
export function GatehouseHost() {
  const { phase } = useEpisode();
  const dialog = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => watchEpisodes(), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '`' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName ?? '')) {
        return;
      }
      event.preventDefault();
      void navigate(GATEHOUSE_PATH);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  useEffect(() => {
    if (phase === 'loading') dialog.current?.focus();
  }, [phase]);

  if (phase === 'idle') return null;

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-labelledby="gatehouse-heading"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === 'Escape') dismiss();
        // Enter at the overlay itself is Enter on the title screen.
        else if (event.target === event.currentTarget && event.key === 'Enter') {
          touch();
          greet();
        }
        // A letter typed at the overlay itself goes to the prompt.
        else if (event.target === event.currentTarget && event.key.length === 1) {
          document.getElementById(COMMAND_ID)?.focus();
        }
      }}
      className="fixed inset-0 z-50 flex justify-center bg-bg px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] outline-none print:hidden"
    >
      <div className="flex min-h-0 w-full max-w-2xl flex-col">
        <div className="flex items-center justify-between gap-3">
          <h2 id="gatehouse-heading" className="eyebrow">
            {phase === 'done' ? TITLE.ready : TITLE.loading}
          </h2>
          {phase === 'done' ? (
            <Button variant="accent" size="sm" onClick={close}>
              {CHROME.goIn}
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={dismiss} className="text-muted">
              {CHROME.skip}
            </Button>
          )}
        </div>
        <Gatehouse
          className="mt-3 flex-1"
          ready={phase === 'done'}
          onLeave={close}
          onTouch={touch}
        />
      </div>
    </div>
  );
}
