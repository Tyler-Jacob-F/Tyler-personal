import type {
  AgentActivityItem,
  AgentToken,
  DiffResponse,
  DocumentWithVersion,
  Version,
} from '@the-keep/shared';

export const ids = {
  doc: '9b2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b',
  owner: '1b2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b',
  v1: '2b2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b',
  v2: '3b2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b',
};

export const chili = {
  title: 'Chili',
  serves: 8,
  activeMinutes: 20,
  totalMinutes: 180,
  ingredients: [
    { heading: 'Meats', items: ['2 lb ground chuck'] },
    { heading: null, items: ['1 onion, diced'] },
  ],
};
export const chili2 = {
  ...chili,
  provenance: 'Steve’s card, 2014',
  proven: { count: 3, last: '2026-02-01' },
  ingredients: [
    { heading: 'Meats', items: ['2 lb ground chuck'] },
    { heading: null, items: ['1 onion, diced', '1 tsp smoked paprika'] },
  ],
};

const author = { kind: 'member' as const, id: ids.owner, name: 'Tyler' };

export const version1: Version = {
  id: ids.v1,
  documentId: ids.doc,
  number: 1,
  body: '# Chili\n\nBrown the beef.\n',
  frontmatter: chili,
  author,
  createdAt: '2026-10-26T12:00:00.000Z',
  authoredAt: null,
  summary: '',
};

export const version2: Version = {
  ...version1,
  id: ids.v2,
  number: 2,
  body: '# Chili\n\nBrown the beef.\nStir in smoked paprika.\n',
  frontmatter: chili2,
  createdAt: '2026-10-26T13:00:00.000Z',
  authoredAt: '2025-01-31T00:00:00.000Z',
  summary: 'added smoked paprika',
};

export const chiliTags = ['course:main', 'main:beef', 'effort:project', 'occasion:cookoff'];

export function recipeDoc(version: Version = version1, tags: string[] = []): DocumentWithVersion {
  return {
    document: {
      id: ids.doc,
      type: 'recipe',
      slug: 'chili',
      ring: 'me',
      owner: ids.owner,
      createdAt: '2026-10-26T12:00:00.000Z',
      currentVersionId: version.id,
      tags,
      deletedAt: null,
    },
    version,
  };
}

export const diff12: DiffResponse = {
  from: { number: 1, summary: '', author, createdAt: version1.createdAt, authoredAt: null },
  to: {
    number: 2,
    summary: 'added smoked paprika',
    author,
    createdAt: version2.createdAt,
    authoredAt: version2.authoredAt,
  },
  body: [
    'Index: chili.md',
    '===================================================================',
    '--- chili.md\tv1',
    '+++ chili.md\tv2',
    '@@ -1,3 +1,4 @@',
    ' # Chili',
    ' ',
    ' Brown the beef.',
    '+Stir in smoked paprika.',
    '',
  ].join('\n'),
  frontmatter: [],
  ingredients: [
    { heading: 'Meats', change: 'same', lines: [{ kind: 'same', text: '2 lb ground chuck' }] },
    {
      heading: null,
      change: 'changed',
      lines: [
        { kind: 'same', text: '1 onion, diced' },
        { kind: 'added', text: '1 tsp smoked paprika' },
      ],
    },
  ],
};

export const tokens: Record<'importer' | 'cowork', AgentToken> = {
  importer: {
    id: '4b2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b',
    name: 'importer',
    scopes: ['read:documents', 'write:recipes'],
    createdAt: '2026-10-30T12:00:00.000Z',
    lastUsedAt: '2026-10-30T13:30:00.000Z',
    revokedAt: null,
  },
  cowork: {
    id: '5b2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b',
    name: 'cowork',
    scopes: ['read:documents', 'write:recipes', 'write:notes'],
    createdAt: '2026-10-29T12:00:00.000Z',
    lastUsedAt: null,
    revokedAt: '2026-10-30T09:00:00.000Z',
  },
};

const QUOTE_ID = '6b2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b';

/** A one-version document in the me ring: a kept quote or verse with its note as the body, or a week of meals. */
function keptDoc(
  type: 'quote' | 'verse' | 'mealplan',
  id: string,
  frontmatter: Record<string, unknown>,
  note = '',
): DocumentWithVersion {
  const version: Version = {
    id: `7${id.slice(1)}`,
    documentId: id,
    number: 1,
    body: note,
    frontmatter,
    author,
    createdAt: '2026-12-10T12:00:00.000Z',
    authoredAt: null,
    summary: '',
  };
  return {
    document: {
      id,
      type,
      slug: `${type}-${id.slice(0, 8)}`,
      ring: 'me',
      owner: ids.owner,
      createdAt: version.createdAt,
      currentVersionId: version.id,
      tags: [],
      deletedAt: null,
    },
    version,
  };
}

export function verseDoc(
  reference = 'Philippians 4:8',
  id = 'eb2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b',
  note = '',
): DocumentWithVersion {
  return keptDoc('verse', id, { title: reference.replace(/-/g, '–'), reference }, note);
}

export const restless = {
  title: 'Augustine: Thou hast made us for thyself, and our…',
  text: 'Thou hast made us for thyself, and our heart is restless until it rests in thee.',
  author: 'Augustine',
  source: 'Confessions, I.1',
};

export function quoteDoc(
  frontmatter: Record<string, unknown> = restless,
  id = QUOTE_ID,
  note = '',
): DocumentWithVersion {
  return keptDoc('quote', id, frontmatter, note);
}

export const MEALPLAN_ID = 'ab2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b';

/** A week of meals as the API returns it; the frontmatter is given whole. */
export function mealPlanDoc(
  frontmatter: Record<string, unknown>,
  id = MEALPLAN_ID,
): DocumentWithVersion {
  return keptDoc('mealplan', id, frontmatter);
}

/** Philippians 4:8 as `/api/passages` answers it in the ESV. */
export const philippians = {
  reference: 'Philippians 4:8',
  translation: 'esv',
  verses: [
    {
      chapter: 4,
      verse: 8,
      text: 'Finally, brothers, whatever is true, whatever is honorable, whatever is just, think about these things.',
    },
  ],
  attribution: { text: 'ESV', url: 'https://www.esv.org' },
};

export const activity: AgentActivityItem[] = [
  {
    kind: 'tagged',
    changeId: 'cb2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b',
    documentId: ids.doc,
    documentType: 'recipe',
    slug: 'chili',
    title: 'Chili',
    tags: chiliTags,
    previousTags: [],
    token: { id: '8b2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b', name: 'claude' },
    createdAt: '2026-10-31T09:00:00.000Z',
  },
  {
    kind: 'version',
    versionId: 'ab2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b',
    documentId: QUOTE_ID,
    documentType: 'quote',
    slug: 'augustine-thou-hast-made-us',
    title: restless.title,
    number: 1,
    summary: 'kept at Tyler’s word',
    token: { id: '8b2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b', name: 'quote-keeper' },
    createdAt: '2026-10-30T10:10:00.000Z',
    authoredAt: null,
  },
  {
    kind: 'version',
    versionId: 'bb2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b',
    documentId: ids.doc,
    documentType: 'recipe',
    slug: 'chili',
    title: 'Chili',
    number: 2,
    summary: 'from the 2014 card',
    token: { id: tokens.importer.id, name: 'importer' },
    createdAt: '2026-10-29T20:00:00.000Z',
    authoredAt: '2014-03-03T00:00:00.000Z',
  },
];
