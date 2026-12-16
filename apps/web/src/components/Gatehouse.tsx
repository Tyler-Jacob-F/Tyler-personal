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
import { formatMs, getTrace, summarize, useTrace } from '@/lib/trace';
import { cn } from '@/lib/utils';

/**
 * The gatehouse (docs/DESIGN-VALUES.md "The gatehouse"): a small MUD. The same component is
 * the loading overlay's body (components/GatehouseHost.tsx) and the whole of `/gatehouse`.
 * A screen of room, a row of commands for a thumb, and a prompt. Like a MUD's prompt, this
 * one carries the vitals: while a page waits it shows how long, measured by lib/trace.ts.
 * The transcript is type; the prompt, what was typed and every real figure are mono.
 */
export function Gatehouse({
  onLeave,
  onTouch,
  ready = false,
  className,
}: {
  /** The player typed `leave`, or walked through a door into the site. */
  onLeave: () => void;
  /** The player did something: the overlay stops closing itself. */
  onTouch?: () => void;
  /** The page behind the overlay has arrived. */
  ready?: boolean;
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

  // The prompt's vitals. A request out for two seconds is most likely waiting on the database.
  const status = facts.loading
    ? fill(
        inFlight && now - inFlight.startedAt >= 2_000
          ? NARRATION.promptWaiting
          : NARRATION.promptCalling,
        {
          elapsed: formatMs(facts.elapsedMs),
        },
      )
    : ready
      ? NARRATION.promptReady
      : null;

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
      <div
        role="log"
        aria-live="polite"
        aria-label="The gatehouse"
        className="min-h-0 flex-1 overflow-y-auto pr-1"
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
        <span
          role="status"
          aria-label="Prompt"
          className={cn(
            'shrink-0 font-mono text-sm tabular-nums',
            facts.loading ? 'text-accent' : 'text-muted',
          )}
        >
          {status ? `<${status}>` : '>'}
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

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');

function TranscriptLine({ line }: { line: Line }) {
  switch (line.kind) {
    case 'title':
      return <p className="font-serif text-xl font-medium text-text-strong">{line.text}</p>;
    case 'input':
      return <p className="mt-4 font-mono text-sm text-muted">&gt; {line.text}</p>;
    case 'exits':
      return <p className="mt-2 font-mono text-sm text-muted">{line.text}</p>;
    case 'event':
      return <p className="reading mt-3 text-muted italic">{line.text}</p>;
    case 'note':
      return (
        <p className="mt-1 font-mono text-xs leading-relaxed whitespace-pre-wrap text-muted tabular-nums">
          {line.text}
        </p>
      );
    default:
      return <p className="reading mt-2">{line.text}</p>;
  }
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
