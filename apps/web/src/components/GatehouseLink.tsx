import { Link } from 'react-router';
import { focusRing } from '@/components/ui/styles';
import { GATEHOUSE_PATH } from '@/lib/gatehouse';
import { CHROME } from '@/lib/gatehouse-world';
import { cn } from '@/lib/utils';

/**
 * The way into the game from anywhere (docs/DESIGN-VALUES.md "The gatehouse"): one quiet
 * line at the foot of every shell and landing, in every ring. Not a nav place.
 */
export function GatehouseLink({ className }: { className?: string }) {
  return (
    <p className={cn('text-xs text-muted print:hidden', className)}>
      <Link
        to={GATEHOUSE_PATH}
        className={cn('rounded-sm underline-offset-2 hover:text-text hover:underline', focusRing)}
      >
        {CHROME.link}
      </Link>
    </p>
  );
}
