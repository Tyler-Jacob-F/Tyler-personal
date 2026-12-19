import type { AgentScope } from '@the-keep/shared';

/** What each scope lets a token do, in the words the Tokens screen shows. */
export const scopeDescriptions: Record<AgentScope, string> = {
  'read:documents': 'List and read documents in every ring',
  'write:recipes': 'Create recipes and save recipe versions',
  'write:notes': 'Create notes and note versions',
  'read:reading': 'Read the reading feed',
  'write:events': 'Keep the group’s calendar: create events and move them',
  'write:guides': 'Post the group’s guide for the week',
  'write:signups': 'Make a sign-up sheet and put names on its slots (the seed from the old sheet)',
  'read:members': 'Read the group directory, to match names to members (the seed only)',
  'write:quotes': 'Add quotes to the commonplace book, which the morning page draws from',
  'write:verses': 'Add passages of Scripture to the commonplace book, by reference',
  'write:mealplans': 'Draft a week of meals and tidy its grocery list',
};
