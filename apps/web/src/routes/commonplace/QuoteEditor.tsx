import { zodResolver } from '@hookform/resolvers/zod';
import { quoteFrontmatterSchema } from '@the-keep/shared';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { useDocumentEditor } from '@/api/editor';
import { Alert } from '@/components/Alert';
import { Loading, QueryError } from '@/components/QueryState';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { FormRow, SaveBar } from '@/components/ui/form-row';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { COMMONPLACE } from '@/lib/commonplace';
import {
  emptyQuote,
  type QuoteFormInput,
  type QuoteFormOutput,
  quoteFormSchema,
  quoteValues,
} from '@/routes/commonplace/forms';
import { EditorHeading, Remove } from '@/routes/commonplace/parts';

/**
 * Keep a quote, or change one: the words, who said them, where, and an optional note.
 * The words are set in the reading face as they are typed, since that is how they will
 * be read; line breaks are kept, for verse.
 */
export function QuoteEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const editor = useDocumentEditor('quote', id);
  if (editor.existing.isError) return <QueryError queries={[editor.existing]} />;
  if (id && editor.existing.isPending) return <Loading />;
  const existing = editor.existing.data;
  const kept = existing ? quoteFrontmatterSchema.safeParse(existing.version.frontmatter) : null;

  return (
    <div className="mx-auto grid w-full max-w-[42rem] gap-6">
      <EditorHeading>{existing ? 'Quote' : 'Keep a quote'}</EditorHeading>
      <QuoteForm
        key={existing?.version.id ?? 'new'}
        defaultValues={
          existing && kept?.success ? quoteValues(kept.data, existing.version.body) : emptyQuote
        }
        error={editor.error?.message ?? null}
        pending={editor.pending}
        onSubmit={async ({ note, ...frontmatter }) => {
          await editor.save({
            frontmatter,
            body: note,
            summary: existing ? 'edited' : '',
          });
          navigate(COMMONPLACE);
        }}
      />
      {existing && (
        <Remove
          what="this quote"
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

function QuoteForm({
  defaultValues,
  error,
  pending,
  onSubmit,
}: {
  defaultValues: QuoteFormInput;
  error: string | null;
  pending: boolean;
  onSubmit(values: QuoteFormOutput): Promise<void>;
}) {
  const form = useForm<QuoteFormInput, unknown, QuoteFormOutput>({
    resolver: zodResolver(quoteFormSchema),
    defaultValues,
  });
  const { control } = form;
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-6" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}

        <FormRow
          control={control}
          name="text"
          label="The words"
          hint="Exactly as written, without quotation marks. Line breaks are kept."
        >
          {(field) => (
            <Textarea
              autoFocus={!defaultValues.text}
              rows={6}
              className="font-serif text-[18px] leading-[1.6]"
              {...field}
            />
          )}
        </FormRow>

        <div className="grid gap-6 sm:grid-cols-2">
          <FormRow control={control} name="author" label="Who said it" hint="Optional.">
            {(field) => <Input autoComplete="off" autoCapitalize="words" {...field} />}
          </FormRow>
          <FormRow
            control={control}
            name="source"
            label="Where"
            hint="Optional. The work, and the year if it helps."
          >
            {(field) => <Input autoComplete="off" {...field} />}
          </FormRow>
        </div>

        <FormRow
          control={control}
          name="note"
          label="Note"
          hint="Optional. Why it is kept; shown under the quote in italic."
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
