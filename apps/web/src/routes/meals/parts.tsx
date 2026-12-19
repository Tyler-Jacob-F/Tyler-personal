import type { Dish } from '@the-keep/shared';
import { Fragment } from 'react';
import { Link } from 'react-router';
import { focusRing } from '@/components/ui/styles';
import { cn } from '@/lib/utils';

/**
 * A night's dishes in a line, a middle dot between them: a recipe is a link in
 * `text-strong`, plain words are plain. On paper the links are just the words.
 */
export function Dishes({ dishes, className }: { dishes: Dish[]; className?: string }) {
  return (
    <p className={cn('font-serif leading-snug', className)}>
      {dishes.map((dish, i) => (
        <Fragment key={i}>
          {dish.recipe ? (
            <Link
              to={`/recipes/${dish.recipe}`}
              className={cn('rounded-sm text-text-strong hover:underline', focusRing)}
            >
              {dish.text}
            </Link>
          ) : (
            <span>{dish.text}</span>
          )}
          {/* The dot holds to the dish before it, so a wrapped line never opens with one. */}
          {i < dishes.length - 1 && <span className="text-muted">{'\u00a0· '}</span>}
        </Fragment>
      ))}
    </p>
  );
}
