import { z } from 'zod';

/** Visibility rings, narrowest first. See docs/DESIGN.md "Auth and access rings". */
export const rings = ['me', 'group', 'public'] as const;
export const ringSchema = z.enum(rings);
export type Ring = z.infer<typeof ringSchema>;

/**
 * Document types the registry knows, in the order they arrived. Later types append here.
 * `questions` (Oct 2026) became `guide` in the Phase 4 refresh (Nov 2, 2026); migration
 * 0008 retired its rows. `brief` (Oct 2026) was removed on Dec 10, 2026, when the morning
 * page stopped being written by an agent; migration 0010 deleted its rows, and `quote` and
 * `verse` arrived the same day. `mealplan` (Dec 19, 2026) is a week of meals
 * (docs/phases/05-meals.md).
 */
export const documentTypes = [
  'recipe',
  'guide',
  'liturgy',
  'signup',
  'event',
  'quote',
  'verse',
  'mealplan',
] as const;
export const documentTypeSchema = z.enum(documentTypes);
export type DocumentType = z.infer<typeof documentTypeSchema>;

export const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'kebab-case only');

export const tagsSchema = z.array(z.string().min(1).max(40)).max(20);

/** Who authored a version: a person from `member` or an agent from `agent_token`. */
export const authorSchema = z.object({
  kind: z.enum(['member', 'agent']),
  id: z.uuid(),
  name: z.string(),
});
export type Author = z.infer<typeof authorSchema>;

/**
 * The document envelope: identity and policy, never content. Content lives in versions.
 * Mirrors the `document` table in apps/api/migrations.
 */
export const documentSchema = z.object({
  id: z.uuid(),
  type: documentTypeSchema,
  slug: slugSchema,
  ring: ringSchema,
  owner: z.uuid(),
  createdAt: z.iso.datetime(),
  currentVersionId: z.uuid().nullable(),
  tags: tagsSchema,
  deletedAt: z.iso.datetime().nullable(),
});
export type Document = z.infer<typeof documentSchema>;

/** Mirrors the `version` table. `frontmatter` is validated by the document type's schema. */
export const versionSchema = z.object({
  id: z.uuid(),
  documentId: z.uuid(),
  number: z.number().int().positive(),
  body: z.string(),
  frontmatter: z.record(z.string(), z.unknown()),
  author: authorSchema,
  createdAt: z.iso.datetime(),
  /** When the content was written, if that differs from when it entered The Keep. */
  authoredAt: z.iso.datetime().nullable(),
  /** One line, "added smoked paprika". Length is enforced on write (api.ts), never on read. */
  summary: z.string(),
});
export type Version = z.infer<typeof versionSchema>;
