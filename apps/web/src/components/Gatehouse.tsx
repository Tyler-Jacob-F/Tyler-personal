import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { type ApiFetch, createApiClient, type TokenSource } from '@/api/client';
import { useApi } from '@/api/context';
import { useAuth } from '@/auth/useAuth';
import { Chip } from '@/components/ui/chip';
import { device } from '@/group/device';
import { COMMAND_ID, describe, factsFrom, type Line, suggestions } from '@/lib/gatehouse';
import { print, run, useSession } from '@/lib/gatehouse-session';
import { NARRATION } from '@/lib/gatehouse-world';
import { getTrace, type RequestTrace, stations, summarize, useTrace } from '@/lib/trace';
import { cn } from '@/lib/utils';

/**
 * The gatehouse (docs/DESIGN-VALUES.md "The gatehouse"): a room in a MUD with the site's
 * own request trace over it. The same component is the loading overlay's body
 * (components/GatehouseHost.tsx) and the whole of `/gatehouse`. The transcript is type, the
 * prompt and every real figure are mono, and nothing here is invented: the trace strip and
 * the notes under the narration read lib/trace.ts.
 */
export function Gatehouse({
  onLeave,
  onTouch,
  feature,
  className,
}: {
  /** The request to keep on the trace strip when none is out; otherwise the latest. */
  feature?: RequestTrace;
  /** The player typed `leave`, or walked through a door into the site. */
  onLeave: () => void;
  /** The player did something: the overlay stops closing itself. */
  onTouch?: () => void;
  className?: string;
}) {
  const trace = useTrace();
  const session = useSession();
  const api = useApi();
  const { getToken } = useAuth();
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [recalled, setRecalled] = useState<number | null>(null);
  const history = useRef<string[]>([]);
  const end = useRef<HTMLDivElement>(null);

  const inFlight = trace.requests.find((request) => request.endedAt === undefined);
  const now = useNow(trace.waiting > 0 || inFlight !== undefined);
  const facts = factsFrom(trace, now);

  // The page arrives with nothing said: describe the room once.
  useEffect(() => {
    if (session.lines.length === 0)
      print(describe(session.game, factsFrom(getTrace(), Date.now())));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' });
  }, [session.lines.length]);

  const submit = (input: string) => {
    const command = input.trim();
    if (!command) return;
    onTouch?.();
    history.current.push(command);
    setRecalled(null);
    setValue('');
    const effect = run(command, facts);
    if (effect?.kind === 'knock') void knock(api, getToken);
    if (effect?.kind === 'leave') onLeave();
    if (effect?.kind === 'navigate') {
      onLeave();
      void navigate(effect.to);
    }
  };

  const recall = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const past = history.current;
    if (past.length === 0) return;
    event.preventDefault();
    const at = recalled ?? past.length;
    const next = event.key === 'ArrowUp' ? Math.max(0, at - 1) : at + 1;
    setRecalled(next >= past.length ? null : next);
    setValue(past[next] ?? '');
  };

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <TraceStrip request={inFlight ?? feature ?? lastOf(trace.requests)} now={now} />
      <div
        role="log"
        aria-live="polite"
        aria-label="The gatehouse"
        className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1"
      >
        {session.lines.map((line) => (
          <TranscriptLine key={line.id} line={line} />
        ))}
        <div ref={end} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Commands">
        {suggestions(session.game, facts).map((command) => (
          <Chip key={command} onClick={() => submit(command)}>
            {command}
          </Chip>
        ))}
      </div>
      <form
        className="mt-3 flex h-11 items-center gap-2 border-t border-border focus-within:border-border-strong"
        onSubmit={(event) => {
          event.preventDefault();
          submit(value);
        }}
      >
        <span aria-hidden="true" className="font-mono text-base text-muted">
          &gt;
        </span>
        <input
          id={COMMAND_ID}
          aria-label="Command"
          value={value}
          onChange={(event) => {
            onTouch?.();
            setValue(event.target.value);
          }}
          onKeyDown={recall}
          placeholder="look"
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          className="h-full min-w-0 flex-1 bg-transparent font-mono text-base text-text-strong outline-none placeholder:text-muted"
        />
      </form>
    </div>
  );
}

/**
 * `knock` is a real request: who am I, through whichever door this browser holds a key to.
 * What comes back is said in a line, with the measured trace under it.
 */
async function knock(api: ApiFetch, getToken: TokenSource) {
  const token = await getToken();
  const held = token ? null : device.load();
  const client = held ? createApiClient(async () => held) : api;
  const path = held ? '/api/group/me' : '/api/me';
  const from = Date.now();
  await client(path, { schema: z.unknown() }).catch(() => undefined);
  const request = [...getTrace().requests]
    .reverse()
    .find((r) => r.path.endsWith(path) && r.startedAt >= from && r.endedAt !== undefined);
  if (!request) return;
  const status = request.status ?? 0;
  const line =
    status === 200
      ? NARRATION.known
      : status === 401 || status === 403
        ? NARRATION.unknown
        : NARRATION.silent;
  print([
    { kind: 'text', text: line },
    { kind: 'note', text: summarize(request) },
  ]);
}

function lastOf(requests: RequestTrace[]): RequestTrace | undefined {
  return requests[requests.length - 1];
}

function TranscriptLine({ line }: { line: Line }) {
  if (line.kind === 'title') {
    return <p className="mt-5 font-serif text-xl font-medium text-text-strong">{line.text}</p>;
  }
  if (line.kind === 'echo') {
    return <p className="mt-4 font-mono text-sm text-muted">&gt; {line.text}</p>;
  }
  if (line.kind === 'note') {
    return (
      <p className="mt-1 font-mono text-xs leading-relaxed text-muted tabular-nums">{line.text}</p>
    );
  }
  return <p className="reading mt-2">{line.text}</p>;
}

/** The live request trace: four stations on a hairline, the one in question in the accent. */
function TraceStrip({ request, now }: { request: RequestTrace | undefined; now: number }) {
  return (
    <div>
      <p className="font-mono text-xs text-muted">
        {request ? `${request.method} ${request.path}` : 'no request yet'}
      </p>
      <ol
        aria-label="Request trace"
        className="mt-2 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4"
      >
        {stations(request, now).map((station) => (
          <li
            key={station.name}
            data-reach={station.reach}
            className={cn(
              'border-t pt-2',
              station.reach === 'active' && 'border-accent motion-safe:animate-pulse',
              station.reach === 'reached' && 'border-text-strong',
              (station.reach === 'ahead' || station.reach === 'skipped') && 'border-border',
            )}
          >
            <p
              className={cn(
                'text-xs font-semibold',
                station.reach === 'active' ? 'text-accent' : 'text-text-strong',
                (station.reach === 'ahead' || station.reach === 'skipped') && 'text-muted',
              )}
            >
              {station.name}
            </p>
            <p className="font-serif text-sm text-muted italic">{station.room}</p>
            <p className="mt-0.5 min-h-4 font-mono text-xs text-text tabular-nums">
              {station.figure}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The time: four times a second while something is being timed, twice a minute otherwise. */
function useNow(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), running ? 250 : 30_000);
    return () => clearInterval(id);
  }, [running]);
  return now;
}
