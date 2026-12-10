import { DEFAULT_LITURGY } from '@the-keep/shared';
import { useRef, useState } from 'react';
import { useGroupDocuments } from '@/api/group';
import { Alert } from '@/components/Alert';
import { Button } from '@/components/ui/button';
import { currentLiturgy, liturgyOf } from '@/group/format';
import { type ImportedGuide, parseGuide } from '@/group/guide-import';
import { inRichmond } from '@/lib/dates';
import { readPdfLines } from '@/lib/pdf-text';

type Outcome =
  | { state: 'idle' }
  | { state: 'reading' }
  | { state: 'failed'; message: string }
  | { state: 'filled'; name: string; missing: string[] };

/**
 * The week's PDF into the guide form (docs/phases/04-group.md "The guide from its PDF").
 * The file is read on this device and goes nowhere; nothing is saved until the person has
 * read the fields and clicked Save. What repeats every week is told apart by the group's
 * own liturgy, or Redeemer's words before one is saved.
 */
export function GuideFromPdf({ onGuide }: { onGuide(guide: ImportedGuide): void }) {
  const input = useRef<HTMLInputElement>(null);
  const liturgies = useGroupDocuments('liturgy');
  const [outcome, setOutcome] = useState<Outcome>({ state: 'idle' });

  async function read(file: File) {
    setOutcome({ state: 'reading' });
    try {
      const lines = await readPdfLines(file);
      if (lines.length === 0)
        return setOutcome({
          state: 'failed',
          message: 'That PDF has no text in it (a scan or a photo). Type the week in below.',
        });
      const liturgy =
        currentLiturgy(liturgyOf(liturgies.data?.items ?? []))?.frontmatter ?? DEFAULT_LITURGY;
      const guide = parseGuide(lines, {
        liturgy,
        today: inRichmond().date,
        fileName: file.name,
      });
      onGuide(guide);
      setOutcome({ state: 'filled', name: file.name, missing: guide.missing });
    } catch {
      setOutcome({
        state: 'failed',
        message: 'That file could not be read as a PDF. Type the week in below.',
      });
    }
  }

  return (
    <section className="grid gap-3" aria-label="From the PDF">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          type="button"
          disabled={outcome.state === 'reading'}
          onClick={() => input.current?.click()}
        >
          {outcome.state === 'reading' ? 'Reading…' : 'Fill from the PDF'}
        </Button>
        <p className="text-sm text-muted">Read on this device; nothing is saved until you save.</p>
      </div>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        aria-label="The week’s PDF"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void read(file);
        }}
      />
      {outcome.state === 'failed' && <Alert tone="danger">{outcome.message}</Alert>}
      {outcome.state === 'filled' && (
        <Alert>
          <p>Filled from {outcome.name}. Read it against the printed guide before you save.</p>
          {outcome.missing.length > 0 && (
            <ul className="mt-2 list-disc pl-5">
              {outcome.missing.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </Alert>
      )}
    </section>
  );
}
