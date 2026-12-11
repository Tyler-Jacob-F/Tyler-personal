import { zodResolver } from '@hookform/resolvers/zod';
import {
  displayReference,
  type Translation,
  verseFrontmatterSchema,
  verseReferenceSchema,
} from '@the-keep/shared';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { useApi } from '@/api/context';
import { useDocumentEditor } from '@/api/editor';
import { passageProblem, usePassageThrough } from '@/api/passages';
import { Alert } from '@/components/Alert';
import { PassageCredit, PassageParagraphs } from '@/components/PassageText';
import { Loading, QueryError } from '@/components/QueryState';
import { TranslationSelect } from '@/components/TranslationSelect';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { FormRow, SaveBar } from '@/components/ui/form-row';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { COMMONPLACE, MORNING_TRANSLATION, useVerses } from '@/lib/commonplace';
import { useTranslation } from '@/lib/translation';
import { useDebounced } from '@/lib/use-debounced';
import {
  emptyVerse,
  type VerseFormInput,
  type VerseFormOutput,
  verseFormSchema,
} from '@/routes/commonplace/forms';
import { EditorHeading, Remove } from '@/routes/commonplace/parts';

/**
 * Keep a passage, or change one: a reference and an optional note. The text is never
 * typed: as soon as the reference reads as one, the passage is shown underneath in the
 * device's translation, which is both the check that it is the passage meant and the
 * check that a source can serve it.
 */
export function VerseEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const editor = useDocumentEditor('verse', id);
  const { verses } = useVerses();
  if (editor.existing.isError) return <QueryError queries={[editor.existing]} />;
  if (id && editor.existing.isPending) return <Loading />;
  const existing = editor.existing.data;
  const kept = existing ? verseFrontmatterSchema.safeParse(existing.version.frontmatter) : null;
  const shown = kept?.success ? displayReference(kept.data.reference) : '';

  return (
    <div className="mx-auto grid w-full max-w-[42rem] gap-6">
      <EditorHeading>{existing ? shown || 'Passage' : 'Keep a passage'}</EditorHeading>
      <VerseForm
        key={existing?.version.id ?? 'new'}
        defaultValues={existing ? { reference: shown, note: existing.version.body } : emptyVerse}
        // The same passage twice would come up twice as often; say so instead of saving it.
        taken={verses.filter((v) => v.id !== id).map((v) => v.item.reference)}
        error={editor.error?.message ?? null}
        pending={editor.pending}
        onSubmit={async (values) => {
          await editor.save({
            frontmatter: { reference: values.reference },
            body: values.note,
            summary: existing ? 'edited' : '',
          });
          navigate(COMMONPLACE);
        }}
      />
      {existing && (
        <Remove
          what={shown}
          pending={editor.pending}
          onConfirm={async () => {
            await editor.remove();
            navigate(COMMONPLACE);
          }}
        />
      )}
    </div>
  );
}

function VerseForm({
  defaultValues,
  taken,
  error,
  pending,
  onSubmit,
}: {
  defaultValues: VerseFormInput;
  taken: string[];
  error: string | null;
  pending: boolean;
  onSubmit(values: VerseFormOutput): Promise<void>;
}) {
  const form = useForm<VerseFormInput, unknown, VerseFormOutput>({
    resolver: zodResolver(verseFormSchema),
    defaultValues,
  });
  const { control } = form;
  const typed = useDebounced(useWatch({ control, name: 'reference' }));
  const parsed = verseReferenceSchema.safeParse(typed);
  const reference = parsed.success ? parsed.data : null;
  const [translation, setTranslation] = useTranslation(MORNING_TRANSLATION);

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(async (values) => {
          if (taken.includes(values.reference)) {
            form.setError('reference', {
              message: `${displayReference(values.reference)} is already kept.`,
            });
            return;
          }
          await onSubmit(values);
        })}
        className="grid gap-6"
        noValidate
      >
        {error && <Alert tone="danger">{error}</Alert>}

        <FormRow
          control={control}
          name="reference"
          label="Reference"
          hint="One verse, a range or a whole chapter: Philippians 4:8, Romans 8:38–39, Psalm 121."
        >
          {(field) => (
            <Input
              autoFocus={!defaultValues.reference}
              autoComplete="off"
              autoCapitalize="words"
              className="font-serif text-xl"
              {...field}
            />
          )}
        </FormRow>

        {reference && (
          <Preview reference={reference} translation={translation} onTranslation={setTranslation} />
        )}

        <FormRow
          control={control}
          name="note"
          label="Note"
          hint="Optional. Why it is kept; shown under the passage in italic."
        >
          {(field) => <Textarea rows={3} className="min-h-20" {...field} />}
        </FormRow>

        <SaveBar label="Keep" pending={pending}>
          <Button asChild variant="ghost" size="sm">
            <Link to={COMMONPLACE}>Cancel</Link>
          </Button>
        </SaveBar>
      </form>
    </Form>
  );
}

/** The passage the reference names, as the morning page will show it. */
function Preview({
  reference,
  translation,
  onTranslation,
}: {
  reference: string;
  translation: Translation;
  onTranslation(next: Translation): void;
}) {
  const api = useApi();
  const passage = usePassageThrough(api, '/api', reference, translation);
  return (
    <section
      aria-label="Preview"
      aria-busy={passage.isPending}
      className="rounded-lg border border-border bg-surface px-5 py-5"
    >
      <h2 className="eyebrow">{displayReference(reference)}</h2>
      <div className="mt-3">
        {passage.isPending ? (
          <p className="reading text-muted italic">Finding the passage…</p>
        ) : passage.isError ? (
          <p className="reading text-muted italic">{passageProblem(passage.error, reference)}</p>
        ) : (
          <>
            <PassageParagraphs verses={passage.data.verses} className="mt-4 first:mt-0" />
            <PassageCredit passage={passage.data} asked={translation} />
          </>
        )}
      </div>
      <TranslationSelect value={translation} onChange={onTranslation} className="mt-4 -mb-2" />
    </section>
  );
}
