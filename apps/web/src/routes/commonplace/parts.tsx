import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ConfirmButton } from '@/components/ConfirmDialog';
import { COMMONPLACE } from '@/lib/commonplace';

/** The way back, as an eyebrow, over the editor's title. */
export function EditorHeading({ children }: { children: ReactNode }) {
  return (
    <div>
      <p className="eyebrow">
        <Link to={COMMONPLACE} className="hover:text-text">
          Commonplace
        </Link>
      </p>
      <h1 className="mt-1 page-title">{children}</h1>
    </div>
  );
}

/** The quiet loss at the foot of an editor: asked once, then gone from the book. */
export function Remove({
  what,
  pending,
  onConfirm,
}: {
  what: string;
  pending: boolean;
  onConfirm(): void;
}) {
  return (
    <div className="border-t border-border pt-4">
      <ConfirmButton
        label="Remove from the book"
        className="-ml-3 text-muted"
        title={`Remove ${what}?`}
        confirmLabel="Remove"
        pending={pending}
        onConfirm={onConfirm}
      >
        It leaves the commonplace book and the morning page stops drawing it.
      </ConfirmButton>
    </div>
  );
}
