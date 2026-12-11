import { z } from 'zod';
import {
  authorSchema,
  documentSchema,
  documentTypeSchema,
  tagsSchema,
  versionSchema,
} from './document.js';
import { memberRoleSchema } from './member.js';
import { agentScopeSchema } from './scopes.js';
import { translationSchema } from './types/translation.js';

/**
 * The brief's normalized caller, in the four kinds docs/phases/04-group.md decided: a
 * signed-in member (the admin, a co-lead, or the legacy `group` role), a device holding
 * the group link (a member once it has claimed a name, a guest until then), and an agent
 * token with scopes.
 */
export const callerSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('member'), id: z.uuid(), role: memberRoleSchema }),
  z
    .object({
      kind: z.literal('group'),
      deviceId: z.uuid(),
      memberId: z.uuid().nullable(),
      role: z.enum(['member', 'guest']),
    })
    .refine((c) => (c.role === 'member') === (c.memberId !== null), {
      message: 'a device is a member exactly when it has claimed one',
    }),
  z.object({ kind: z.literal('agent'), id: z.uuid(), scopes: z.array(agentScopeSchema) }),
]);
export type Caller = z.infer<typeof callerSchema>;
export type GroupCaller = Extract<Caller, { kind: 'group' }>;

export const meResponseSchema = z.object({
  caller: callerSchema,
  /** Null for an agent, which has a name but no address. */
  email: z.email().nullable(),
  displayName: z.string(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

/** A document together with its current version, which is what every screen wants. */
export const documentWithVersionSchema = z.object({
  document: documentSchema,
  version: versionSchema,
});
export type DocumentWithVersion = z.infer<typeof documentWithVersionSchema>;

/**
 * The cap is 500 since Dec 10, 2026: the morning page draws the day's quote and verse from
 * the whole of each collection, so the list has to be able to return a whole collection.
 */
export const LIST_DOCUMENTS_MAX = 500;
export const listDocumentsQuerySchema = z.object({
  type: documentTypeSchema.optional(),
  limit: z.coerce.number().int().min(1).max(LIST_DOCUMENTS_MAX).default(50),
});
export type ListDocumentsQuery = z.infer<typeof listDocumentsQuerySchema>;

export const listDocumentsResponseSchema = z.object({
  items: z.array(documentWithVersionSchema),
});
export type ListDocumentsResponse = z.infer<typeof listDocumentsResponseSchema>;

/** `tags=course:breakfast,flag:vegetarian` on the URL, or a list from a tool call. */
const tagListSchema = z.preprocess(
  (value) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean)
      : value,
  tagsSchema.default([]),
);

/**
 * `GET /api/documents/search` and the `search_documents` tool: words over title, tags and
 * body (web-search syntax: quotes, minus, or), a type, and tags the document must carry,
 * every one of them. An empty `q` with tags is a facet browse; nothing at all lists newest
 * first, like `GET /api/documents`.
 */
export const searchDocumentsQuerySchema = z.object({
  q: z.string().trim().max(200).default(''),
  type: documentTypeSchema.optional(),
  tags: tagListSchema,
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type SearchDocumentsQuery = z.infer<typeof searchDocumentsQuerySchema>;
export type SearchDocumentsInput = z.input<typeof searchDocumentsQuerySchema>;

export const searchDocumentsResponseSchema = z.object({
  items: z.array(documentWithVersionSchema),
  /** How many live documents the type has in all, for "6 of 12". */
  total: z.number().int().nonnegative(),
  /** What was searched, as the server read it. */
  q: z.string(),
  tags: z.array(z.string()),
});
export type SearchDocumentsResponse = z.infer<typeof searchDocumentsResponseSchema>;

/** Frontmatter is validated a second time against the type's own schema, server-side. */
/** Accepts a date only, or a full timestamp; stored as the start of that day in UTC when a date. */
export const authoredAtSchema = z
  .union([z.iso.datetime(), z.iso.date().transform((d) => `${d}T00:00:00.000Z`)])
  .nullable()
  .optional();

export const createDocumentRequestSchema = z.object({
  type: documentTypeSchema,
  frontmatter: z.record(z.string(), z.unknown()),
  body: z.string().max(200_000),
  summary: z.string().trim().max(500).default(''),
  tags: tagsSchema.default([]),
  authoredAt: authoredAtSchema,
});
export type CreateDocumentRequest = z.infer<typeof createDocumentRequestSchema>;

export const createVersionRequestSchema = z.object({
  frontmatter: z.record(z.string(), z.unknown()),
  body: z.string().max(200_000),
  summary: z.string().trim().max(500).default(''),
  authoredAt: authoredAtSchema,
});
export type CreateVersionRequest = z.infer<typeof createVersionRequestSchema>;

/**
 * Replace a document's tags (`PUT /api/documents/{id}/tags`, the `set_tags` tool). The full
 * set, validated against the type's vocabulary server-side; no version is written.
 */
export const setTagsRequestSchema = z.object({ tags: tagsSchema });
export type SetTagsRequest = z.infer<typeof setTagsRequestSchema>;

export const listVersionsResponseSchema = z.object({
  items: z.array(versionSchema),
});
export type ListVersionsResponse = z.infer<typeof listVersionsResponseSchema>;

export const diffQuerySchema = z.object({
  from: z.coerce.number().int().positive(),
  to: z.coerce.number().int().positive(),
});
export type DiffQuery = z.infer<typeof diffQuerySchema>;

export const frontmatterChangeSchema = z.object({
  key: z.string(),
  change: z.enum(['added', 'removed', 'changed']),
  from: z.unknown().optional(),
  to: z.unknown().optional(),
});
export type FrontmatterChange = z.infer<typeof frontmatterChangeSchema>;

const versionRefSchema = z.object({
  number: z.number().int().positive(),
  summary: z.string(),
  author: authorSchema,
  createdAt: z.iso.datetime(),
  authoredAt: z.iso.datetime().nullable(),
});

/** One ingredient line in a group diff. */
export const ingredientLineChangeSchema = z.object({
  kind: z.enum(['added', 'removed', 'same']),
  text: z.string(),
});

/** A group of ingredients diffed line by line; groups match on heading. */
export const ingredientGroupDiffSchema = z.object({
  heading: z.string().nullable(),
  change: z.enum(['added', 'removed', 'changed', 'same']),
  lines: z.array(ingredientLineChangeSchema),
});
export type IngredientGroupDiff = z.infer<typeof ingredientGroupDiffSchema>;

export const diffResponseSchema = z.object({
  from: versionRefSchema,
  to: versionRefSchema,
  /** Unified diff of `body`, as the `diff` package's createPatch emits it. */
  body: z.string(),
  /** Key-level changes to frontmatter, `ingredients` excluded. */
  frontmatter: z.array(frontmatterChangeSchema),
  /** Present when the type has ingredient groups: a line diff per group. */
  ingredients: z.array(ingredientGroupDiffSchema).optional(),
});
export type DiffResponse = z.infer<typeof diffResponseSchema>;

export const apiErrorSchema = z.object({
  error: z.string(),
  message: z.string(),
  issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

// ---------- passages ----------

/** `GET /api/passages?ref=Ephesians 1:15-23&translation=kjv` (docs/phases/04-group.md "The refresh"). */
export const passageQuerySchema = z.object({
  ref: z.string().trim().min(1).max(80),
  translation: translationSchema.default('kjv'),
});
export type PassageQuery = z.infer<typeof passageQuerySchema>;

export const verseSchema = z.object({
  chapter: z.number().int().positive(),
  verse: z.number().int().positive(),
  text: z.string(),
});
export type Verse = z.infer<typeof verseSchema>;

/** Who to credit under a passage: what the source's terms ask the page to show. */
export const attributionSchema = z.object({
  text: z.string(),
  url: z.url().optional(),
});
export type Attribution = z.infer<typeof attributionSchema>;

/**
 * A reading resolved to text: the reference as the source names it, the translation it is
 * in (the Douay-Rheims when the one asked for has no Apocrypha), its verses in order, the
 * credit its licence asks for, and API.Bible's fair-use token when the text is theirs.
 */
export const passageSchema = z.object({
  reference: z.string(),
  translation: translationSchema,
  verses: z.array(verseSchema).min(1),
  attribution: attributionSchema.optional(),
  fums: z.string().optional(),
});
export type Passage = z.infer<typeof passageSchema>;
