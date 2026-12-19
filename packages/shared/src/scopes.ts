import { z } from 'zod';
import type { DocumentType } from './document.js';

/**
 * Agent scopes are verbs on types (docs/DESIGN.md "Auth and access rings"). The list is
 * the brief's plus the four the Group phase added (docs/phases/04-group.md): `write:events`
 * and `write:guides` for the `claude` token to keep the calendar and post the week's guide
 * (`write:questions` until the Nov 2, 2026 refresh; migration 0008 renamed it on tokens);
 * `write:signups` (a sheet and the names on its slots) and `read:members` (the directory,
 * so a name can be matched to a row) for the one-time seed from the Google Sheet, removed
 * from the token once it is done. `write:briefs` left with the brief type (Dec 10, 2026;
 * migration 0010 took it off every token) and `write:quotes` and `write:verses` arrived:
 * an agent may add to the two collections the morning page draws from, never choose the
 * day's draw. `write:mealplans` (Dec 19, 2026; docs/phases/05-meals.md) lets an agent
 * draft a week of meals and tidy its grocery list. A token carries a subset and nothing here grants
 * promotion, member management or token management.
 */
export const agentScopes = [
  'read:documents',
  'write:recipes',
  'write:notes',
  'read:reading',
  'write:events',
  'write:guides',
  'write:signups',
  'read:members',
  'write:quotes',
  'write:verses',
  'write:mealplans',
] as const;
export const agentScopeSchema = z.enum(agentScopes);
export type AgentScope = z.infer<typeof agentScopeSchema>;

/**
 * Which scope lets an agent write a document of each type. Total over the registry on
 * purpose: adding a type means deciding whether agents may write it (`null` says no).
 */
export const writeScopeByType: Record<DocumentType, AgentScope | null> = {
  recipe: 'write:recipes',
  guide: 'write:guides',
  liturgy: null,
  signup: 'write:signups',
  event: 'write:events',
  quote: 'write:quotes',
  verse: 'write:verses',
  mealplan: 'write:mealplans',
};

export function writeScopeFor(type: DocumentType): AgentScope | null {
  return writeScopeByType[type];
}
