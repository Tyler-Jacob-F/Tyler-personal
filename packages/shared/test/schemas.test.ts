import {
  buildGroceries,
  currentPlan,
  DEFAULT_WEEK_START,
  dishSchema,
  groceryCounts,
  MEALPLAN_NIGHTS,
  mealPlanFrontmatterSchema,
  nextWeekOf,
  planDates,
  plannedRecipes,
  type RecipeLines,
  STAPLES_GROUP,
  agentScopes,
  agentScopeSchema,
  agentTokenNameSchema,
  agentTokenSecretSchema,
  callerSchema,
  createAgentTokenRequestSchema,
  updateAgentTokenRequestSchema,
  createDocumentRequestSchema,
  displayReference,
  documentTypes,
  quoteFrontmatterSchema,
  verseFrontmatterSchema,
  writeScopeByType,
  writeScopeFor,
  createVersionRequestSchema,
  ingredientLines,
  diffQuerySchema,
  documentSchema,
  isDocumentType,
  parseFrontmatter,
  recipeFrontmatterSchema,
  schemaFor,
  slugify,
  typeGuides,
  recipeFacetNames,
  recipeFacets,
  recipeFlags,
  recipeTagsSchema,
  recipeTagsOf,
  recipeTaxonomyGuide,
  parseRecipeTag,
  parseTags,
  facetTag,
  flagTag,
  tagLabel,
  valueLabel,
  setTagsRequestSchema,
  agentActivityItemSchema,
  versionSchema,
  groupLinkTokenSchema,
  deviceTokenSchema,
  createMemberRequestSchema,
  updateMemberRequestSchema,
  makeColeadRequestSchema,
  memberRoles,
  guideFrontmatterSchema,
  liturgyFrontmatterSchema,
  DEFAULT_LITURGY,
  currentWeek,
  passageSchema,
  translations,
  translationInfo,
  translationNames,
  APOCRYPHA_FALLBACK,
  signupFrontmatterSchema,
  signupOpen,
  allergens,
  updateClaimRequestSchema,
  eventFrontmatterSchema,
} from '../src/index.js';

const ids = { id: '9b2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b' };

const chili = {
  title: 'Chili',
  serves: 8,
  activeMinutes: 20,
  totalMinutes: 180,
  provenance: 'Steve\u2019s card, 2014',
  proven: { count: 3, last: '2026-02-01' },
  ingredients: [
    { heading: 'Meats', items: ['2 lb ground chuck'] },
    { heading: null, items: ['1 onion, diced', '2 tbsp chili powder'] },
  ],
};

describe('recipe frontmatter', () => {
  it('accepts a complete recipe and trims strings', () => {
    const parsed = recipeFrontmatterSchema.parse({ ...chili, title: '  Chili ' });
    expect(parsed.title).toBe('Chili');
    expect(parsed.ingredients).toHaveLength(2);
  });

  it('rejects a recipe without ingredients or a title, and a zero serves count', () => {
    expect(recipeFrontmatterSchema.safeParse({ ...chili, ingredients: [] }).success).toBe(false);
    expect(
      recipeFrontmatterSchema.safeParse({ ...chili, ingredients: [{ heading: 'x', items: [] }] })
        .success,
    ).toBe(false);
    expect(recipeFrontmatterSchema.safeParse({ ...chili, serves: 0 }).success).toBe(false);
    expect(recipeFrontmatterSchema.safeParse({ ...chili, title: '' }).success).toBe(false);
  });

  it('lets serves and the minutes be absent: recipes say "simmer 2–3 hr", not "total: 180"', () => {
    const parsed = recipeFrontmatterSchema.parse({
      title: 'Chili',
      ingredients: chili.ingredients,
    });
    expect(parsed.serves).toBeUndefined();
    expect(parsed.totalMinutes).toBeUndefined();
    expect(parsed.proven).toBeUndefined();
    expect(parsed.provenance).toBeUndefined();
  });

  it('no longer knows the Phase 1 names: servings, prepMinutes and cookMinutes are dropped on parse', () => {
    const parsed = recipeFrontmatterSchema.parse({
      title: 'Chili',
      ingredients: chili.ingredients,
      servings: 8,
      prepMinutes: 20,
      cookMinutes: 180,
    });
    expect(parsed).toEqual({ title: 'Chili', ingredients: chili.ingredients });
  });

  it('keeps active minutes within total minutes', () => {
    expect(
      recipeFrontmatterSchema.safeParse({ ...chili, activeMinutes: 200, totalMinutes: 180 })
        .success,
    ).toBe(false);
    expect(
      recipeFrontmatterSchema.safeParse({ ...chili, totalMinutes: undefined, activeMinutes: 200 })
        .success,
    ).toBe(true);
  });

  it('reads proven as a cook count with a last date, lifting a bare true and dropping false', () => {
    expect(recipeFrontmatterSchema.parse({ ...chili, proven: true }).proven).toEqual({ count: 1 });
    expect(recipeFrontmatterSchema.parse({ ...chili, proven: false }).proven).toBeUndefined();
    expect(recipeFrontmatterSchema.parse({ ...chili, proven: null }).proven).toBeUndefined();
    expect(recipeFrontmatterSchema.safeParse({ ...chili, proven: { count: 0 } }).success).toBe(
      false,
    );
    expect(
      recipeFrontmatterSchema.safeParse({ ...chili, proven: { count: 2, last: 'last winter' } })
        .success,
    ).toBe(false);
  });

  it('lifts the flat ingredient list older versions stored into one unnamed group', () => {
    const parsed = recipeFrontmatterSchema.parse({
      ...chili,
      ingredients: ['2 lb beef', '1 onion'],
    });
    expect(parsed.ingredients).toEqual([{ heading: null, items: ['2 lb beef', '1 onion'] }]);
    expect(ingredientLines(parsed.ingredients)).toEqual(['2 lb beef', '1 onion']);
  });

  it('defaults a missing heading to null', () => {
    const parsed = recipeFrontmatterSchema.parse({ ...chili, ingredients: [{ items: ['salt'] }] });
    expect(parsed.ingredients[0]!.heading).toBeNull();
  });

  it('rejects fractional minutes and non-integer serves', () => {
    expect(recipeFrontmatterSchema.safeParse({ ...chili, activeMinutes: 1.5 }).success).toBe(false);
    expect(recipeFrontmatterSchema.safeParse({ ...chili, serves: '8' }).success).toBe(false);
  });
});

describe('recipe taxonomy', () => {
  it('names the facets and flags of the contract', () => {
    expect(recipeFacetNames).toEqual([
      'course',
      'main',
      'effort',
      'technique',
      'season',
      'occasion',
    ]);
    expect(recipeFacets.course).toHaveLength(9);
    expect(recipeFacets.main).toHaveLength(11);
    expect(recipeFacets.main).toContain('turkey');
    expect(recipeTagsSchema.parse(['main:turkey'])).toEqual(['main:turkey']);
    expect(recipeFacets.technique).toContain('ferment-preserve');
    expect([...recipeFlags]).toEqual(['kid-approved', 'vegetarian', 'gluten-free']);
    expect(valueLabel('soup-stew')).toBe('Soup & stew');
    expect(valueLabel('slow-cooker')).toBe('Slow cooker');
    expect(valueLabel('any')).toBe('Any');
    expect(tagLabel('course:main')).toBe('Main');
    expect(tagLabel('flag:gluten-free')).toBe('Gluten-free');
    expect(tagLabel('camping')).toBe('camping');
  });

  it('accepts facets, flags and free tags, collapsing duplicates into the contract order', () => {
    expect(
      recipeTagsSchema.parse([
        'camping',
        'flag:vegetarian',
        'course:breakfast',
        'main:eggs',
        'course:breakfast',
        'effort:weeknight',
      ]),
    ).toEqual(['course:breakfast', 'main:eggs', 'effort:weeknight', 'flag:vegetarian', 'camping']);
    expect(parseTags('recipe', [])).toEqual([]);
    expect(parseTags('quote', ['anything:goes'])).toEqual(['anything:goes']);
  });

  it('refuses an unknown facet value, an unknown namespace, and two values for one facet', () => {
    const bad = recipeTagsSchema.safeParse(['course:brunch']);
    expect(bad.success).toBe(false);
    expect(bad.error!.issues[0]!.message).toMatch(/not a value of course; one of breakfast/);
    const unknown = recipeTagsSchema.safeParse(['cuisine:thai']);
    expect(unknown.success).toBe(false);
    expect(unknown.error!.issues[0]!.message).toMatch(/unknown namespace/);
    const two = recipeTagsSchema.safeParse(['course:main', 'course:side']);
    expect(two.success).toBe(false);
    expect(two.error!.issues[0]!.message).toMatch(/one value per facet/);
    expect(recipeTagsSchema.safeParse(['flag:proven']).success).toBe(false);
  });

  it('reads a document’s tags back by facet, for screens', () => {
    expect(
      recipeTagsOf(['course:main', 'main:beef', 'flag:kid-approved', 'camping', 'bogus:x']),
    ).toEqual({
      facets: { course: 'main', main: 'beef' },
      flags: ['kid-approved'],
      free: ['camping'],
    });
    expect(parseRecipeTag('season:winter')).toEqual({
      kind: 'facet',
      facet: 'season',
      value: 'winter',
    });
    expect(facetTag('course', 'main')).toBe('course:main');
    expect(flagTag('vegetarian')).toBe('flag:vegetarian');
  });

  it('is in the recipe guide the tools show a model', () => {
    expect(schemaFor('recipe').guide).toContain('course:');
    expect(schemaFor('recipe').guide).toContain('activeMinutes');
    expect(schemaFor('recipe').guide).toContain('proven');
    expect(schemaFor('recipe').guide).not.toContain('servings');
    expect(recipeTaxonomyGuide()).toContain('flag:<name>');
  });
});

describe('quote and verse frontmatter', () => {
  const quote = {
    text: '  Thou hast made us for thyself, and our heart is restless until it rests in thee.  ',
    author: 'Augustine',
    source: 'Confessions, I.1',
  };

  it('quote: the words, an author and a source, titled from the author and the opening', () => {
    const parsed = quoteFrontmatterSchema.parse(quote);
    expect(parsed.text).toBe(quote.text.trim());
    expect(parsed.title).toBe('Augustine: Thou hast made us for thyself, and our…');
    expect(quoteFrontmatterSchema.parse({ text: 'Know thyself.' }).title).toBe('Know thyself.');
    expect(quoteFrontmatterSchema.parse({ ...quote, title: 'Restless' }).title).toBe('Restless');
    expect(quoteFrontmatterSchema.safeParse({ author: 'Augustine' }).success).toBe(false);
    expect(quoteFrontmatterSchema.safeParse({ text: '  ' }).success).toBe(false);
    expect(quoteFrontmatterSchema.safeParse({ text: 'x', author: '' }).success).toBe(false);
  });

  it('verse: a reference, one verse or a range, stored the standard way and titled from it', () => {
    expect(verseFrontmatterSchema.parse({ reference: 'Philippians 4:8' })).toEqual({
      reference: 'Philippians 4:8',
      title: 'Philippians 4:8',
    });
    const range = verseFrontmatterSchema.parse({ reference: ' Phil 4:4–9 ' });
    expect(range.reference).toBe('Philippians 4:4-9');
    expect(range.title).toBe('Philippians 4:4–9');
    expect(verseFrontmatterSchema.parse({ reference: 'Psalm 121' }).reference).toBe('Psalm 121');
    expect(verseFrontmatterSchema.parse({ reference: 'Ps 119:1-8, 33-40' }).reference).toBe(
      'Psalm 119:1-8; 119:33-40',
    );
    expect(verseFrontmatterSchema.parse({ reference: 'Romans 8:38–9:1' }).reference).toBe(
      'Romans 8:38-9:1',
    );
    expect(displayReference('Romans 8:38-39')).toBe('Romans 8:38–39');
  });

  it('verse: refuses a book no Bible has, a book with no chapter, and anything carrying text', () => {
    for (const reference of ['Hezekiah 3:16', 'Philippians', 'whatever is true', '4:8', '']) {
      expect(verseFrontmatterSchema.safeParse({ reference }).success).toBe(false);
    }
    const bad = verseFrontmatterSchema.safeParse({ reference: 'Hezekiah 3:16' });
    expect(bad.error!.issues[0]!.message).toMatch(/as a Bible gives them/);
  });

  it('both are registered in the me ring, each with its own write scope and a guide', () => {
    for (const type of ['quote', 'verse'] as const) {
      expect(schemaFor(type).defaultRing).toBe('me');
      expect(typeGuides()).toMatch(new RegExp(`${type}: a `));
    }
    expect(writeScopeFor('quote')).toBe('write:quotes');
    expect(writeScopeFor('verse')).toBe('write:verses');
    expect(parseFrontmatter('verse', { reference: 'Jn 3:16' }).title).toBe('John 3:16');
    expect(isDocumentType('brief')).toBe(false);
  });
});

describe('registry', () => {
  it('resolves recipe to its schema, default ring and a guide for the model', () => {
    expect(schemaFor('recipe').defaultRing).toBe('me');
    expect(schemaFor('recipe').schema).toBe(recipeFrontmatterSchema);
    expect(schemaFor('recipe').guide).toMatch(/^recipe: /);
    expect(typeGuides()).toContain('ingredients');
    expect(isDocumentType('recipe')).toBe(true);
  });

  it('throws on an unknown type', () => {
    expect(() => schemaFor('essay')).toThrow();
    expect(isDocumentType('essay')).toBe(false);
  });

  it('parses frontmatter for a type', () => {
    expect(parseFrontmatter('recipe', chili)).toEqual(chili);
    expect(() => parseFrontmatter('recipe', { title: 'x' })).toThrow();
  });
});

describe('document envelope', () => {
  const doc = {
    id: '9b2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b',
    type: 'recipe',
    slug: 'chili',
    ring: 'me',
    owner: '1b2c6a6e-3b6e-4b2e-9a6e-2c6a6e3b6e4b',
    createdAt: '2026-10-26T12:00:00.000Z',
    currentVersionId: null,
    tags: [],
    deletedAt: null,
  };

  it('accepts a fresh document', () => {
    expect(documentSchema.parse(doc)).toEqual(doc);
  });

  it('rejects an unknown ring and a non-kebab slug', () => {
    expect(documentSchema.safeParse({ ...doc, ring: 'everyone' }).success).toBe(false);
    expect(documentSchema.safeParse({ ...doc, slug: 'Chili Con Carne' }).success).toBe(false);
  });

  it('requires an author on every version', () => {
    const version = {
      id: doc.id,
      documentId: doc.id,
      number: 1,
      body: '# Chili',
      frontmatter: chili,
      author: { kind: 'member', id: doc.owner, name: 'Tyler' },
      createdAt: doc.createdAt,
      authoredAt: null,
      summary: '',
    };
    expect(versionSchema.parse(version)).toEqual(version);
    expect(versionSchema.safeParse({ ...version, author: undefined }).success).toBe(false);
    expect(versionSchema.safeParse({ ...version, number: 0 }).success).toBe(false);
  });
});

describe('API DTOs', () => {
  it('defaults summary and tags on create', () => {
    const parsed = createDocumentRequestSchema.parse({
      type: 'recipe',
      frontmatter: chili,
      body: '',
    });
    expect(parsed.summary).toBe('');
    expect(parsed.tags).toEqual([]);
  });

  it('accepts authoredAt as a date or a timestamp, or not at all', () => {
    const base = { type: 'recipe', frontmatter: chili, body: '' };
    expect(createDocumentRequestSchema.parse(base).authoredAt).toBeUndefined();
    expect(
      createDocumentRequestSchema.parse({ ...base, authoredAt: '2023-11-06' }).authoredAt,
    ).toBe('2023-11-06T00:00:00.000Z');
    expect(
      createDocumentRequestSchema.parse({ ...base, authoredAt: '2025-01-31T22:12:15.000Z' })
        .authoredAt,
    ).toBe('2025-01-31T22:12:15.000Z');
    expect(
      createDocumentRequestSchema.safeParse({ ...base, authoredAt: 'last winter' }).success,
    ).toBe(false);
  });

  it('caps the summary on write but reads any stored length back', () => {
    const long = 'x'.repeat(501);
    expect(
      createVersionRequestSchema.safeParse({ frontmatter: chili, body: '', summary: long }).success,
    ).toBe(false);
    expect(
      createVersionRequestSchema.parse({ frontmatter: chili, body: '', summary: 'x'.repeat(500) })
        .summary,
    ).toHaveLength(500);
    expect(versionSchema.shape.summary.safeParse('y'.repeat(2000)).success).toBe(true);
  });

  it('takes a full tag set on set_tags and knows both activity row kinds', () => {
    expect(setTagsRequestSchema.parse({ tags: ['course:main'] })).toEqual({
      tags: ['course:main'],
    });
    expect(setTagsRequestSchema.safeParse({}).success).toBe(false);
    const base = {
      documentId: ids.id,
      documentType: 'recipe',
      slug: 'chili',
      title: 'Chili',
      token: { id: ids.id, name: 'claude' },
      createdAt: '2026-10-30T12:00:00.000Z',
    };
    expect(
      agentActivityItemSchema.safeParse({
        ...base,
        kind: 'tagged',
        changeId: ids.id,
        tags: ['course:main'],
        previousTags: [],
      }).success,
    ).toBe(true);
    expect(
      agentActivityItemSchema.safeParse({
        ...base,
        kind: 'version',
        versionId: ids.id,
        number: 2,
        summary: '',
        authoredAt: null,
      }).success,
    ).toBe(true);
    expect(agentActivityItemSchema.safeParse({ ...base, kind: 'renamed' }).success).toBe(false);
  });

  it('coerces diff query numbers from strings', () => {
    expect(diffQuerySchema.parse({ from: '1', to: '2' })).toEqual({ from: 1, to: 2 });
    expect(diffQuerySchema.safeParse({ from: '0', to: '2' }).success).toBe(false);
  });
});

describe('slugify', () => {
  it('kebab-cases a title', () => {
    expect(slugify('Chili')).toBe('chili');
    expect(slugify("Grandma's Chili (Texas style)!")).toBe('grandma-s-chili-texas-style');
    expect(slugify('Crème brûlée')).toBe('creme-brulee');
  });

  it('never returns an empty slug', () => {
    expect(slugify('***')).toBe('untitled');
  });
});

describe('agent scopes and tokens', () => {
  it('knows exactly its scopes: the brief’s, less write:briefs, the Group phase’s four, and the two collections', () => {
    expect([...agentScopes]).toEqual([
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
    ]);
    expect(agentScopeSchema.safeParse('write:documents').success).toBe(false);
  });

  it('maps a write on a type to its scope, for every type the registry knows', () => {
    expect(writeScopeFor('recipe')).toBe('write:recipes');
    for (const type of documentTypes) expect(type in writeScopeByType).toBe(true);
  });

  it('recognizes a secret by its shape', () => {
    const secret = `keep_${'A'.repeat(43)}`;
    expect(agentTokenSecretSchema.parse(secret)).toBe(secret);
    expect(agentTokenSecretSchema.safeParse(`keep_${'A'.repeat(42)}`).success).toBe(false);
    expect(agentTokenSecretSchema.safeParse(`kept_${'A'.repeat(43)}`).success).toBe(false);
    expect(agentTokenSecretSchema.safeParse(`keep_${'A'.repeat(42)}+`).success).toBe(false);
  });

  it('collapses duplicate scopes into the brief order and insists on at least one', () => {
    const parsed = createAgentTokenRequestSchema.parse({
      name: 'cowork',
      scopes: ['write:notes', 'read:documents', 'write:notes', 'write:recipes'],
    });
    expect(parsed.scopes).toEqual(['read:documents', 'write:recipes', 'write:notes']);
    expect(createAgentTokenRequestSchema.safeParse({ name: 'x', scopes: [] }).success).toBe(false);
    expect(
      createAgentTokenRequestSchema.safeParse({ name: 'x', scopes: ['write:documents'] }).success,
    ).toBe(false);
  });

  it('edits take the same scope set rules as creation', () => {
    expect(
      updateAgentTokenRequestSchema.parse({ scopes: ['write:notes', 'read:documents'] }),
    ).toEqual({
      scopes: ['read:documents', 'write:notes'],
    });
    expect(updateAgentTokenRequestSchema.safeParse({ scopes: [] }).success).toBe(false);
    expect(
      updateAgentTokenRequestSchema.safeParse({ name: 'x', scopes: ['read:documents'] }).data,
    ).toEqual({
      scopes: ['read:documents'],
    });
  });

  it('keeps token names short, lowercase and hyphenated', () => {
    for (const name of ['importer', 'brief-writer', 'cowork2']) {
      expect(agentTokenNameSchema.parse(name)).toBe(name);
    }
    for (const name of ['Importer', 'brief writer', '-x', 'x-', 'a--b', '', 'x'.repeat(41)]) {
      expect(agentTokenNameSchema.safeParse(name).success, name).toBe(false);
    }
  });

  it('holds an agent caller to known scopes', () => {
    expect(
      callerSchema.safeParse({ kind: 'agent', id: ids.id, scopes: ['write:documents'] }).success,
    ).toBe(false);
    expect(
      callerSchema.safeParse({ kind: 'agent', id: ids.id, scopes: ['write:recipes'] }).success,
    ).toBe(true);
  });
});

describe('members, the link and devices', () => {
  it('shapes the link token as 43 bare base64url characters and the device token with its prefix', () => {
    const token = 'A'.repeat(43);
    expect(groupLinkTokenSchema.safeParse(token).success).toBe(true);
    expect(groupLinkTokenSchema.safeParse(`keep_${token}`).success).toBe(false);
    expect(deviceTokenSchema.safeParse(`keepd_${token}`).success).toBe(true);
    expect(deviceTokenSchema.safeParse(`keep_${token}`).success).toBe(false);
    expect(deviceTokenSchema.safeParse(token).success).toBe(false);
  });

  it('asks a new member for a name and nothing else, and lowercases a co-lead email', () => {
    expect(createMemberRequestSchema.parse({ displayName: ' Oscar ' })).toEqual({
      displayName: 'Oscar',
    });
    expect(createMemberRequestSchema.safeParse({ displayName: '' }).success).toBe(false);
    expect(updateMemberRequestSchema.parse({ phone: null, notes: '  ' })).toEqual({
      phone: null,
      notes: '',
    });
    expect(makeColeadRequestSchema.parse({ email: ' Kelly@Example.com ' })).toEqual({
      email: 'kelly@example.com',
    });
  });

  it('admits the colead role on a member caller', () => {
    expect(callerSchema.safeParse({ kind: 'member', id: ids.id, role: 'colead' }).success).toBe(
      true,
    );
    expect(memberRoles).toEqual(['admin', 'colead', 'group']);
  });
});

describe('the group’s types', () => {
  it('guide: weekOf is a date, the lists default empty, and "this week" is the newest within six days ahead', () => {
    const g = guideFrontmatterSchema.parse({
      title: 'A school for the formation of the saints',
      weekOf: '2026-11-05',
      series: 'Sanctuary',
      week: 4,
      opening: [
        { voice: 'leader', text: 'O God and Father of all, whom the whole heavens adore:' },
        { voice: 'people', text: 'Let the whole earth also worship you.' },
      ],
      readings: ['Ephesians 1:15–23', 'Matthew 5:1–12'],
      reflection: 'The Church molds and shapes humans into the image of Christ.',
      questions: ['Look at the traits described in the Matthew passage.'],
      closing: [{ voice: 'leader', text: 'Glory to God whose power, working in us. Amen.' }],
      source: 'Redeemer’s Sanctuary guide, week four · Fall 2026',
    });
    expect(g.readings).toHaveLength(2);
    const bare = guideFrontmatterSchema.parse({ title: 'Week', weekOf: '2026-11-05' });
    expect(bare).toEqual({
      title: 'Week',
      weekOf: '2026-11-05',
      opening: [],
      readings: [],
      questions: [],
      closing: [],
    });
    expect(guideFrontmatterSchema.safeParse({ title: 'x', weekOf: 'Thursday' }).success).toBe(
      false,
    );
    expect(
      guideFrontmatterSchema.safeParse({
        title: 'x',
        weekOf: '2026-11-05',
        opening: [{ voice: 'choir', text: 'la' }],
      }).success,
    ).toBe(false);
    expect(guideFrontmatterSchema.safeParse({ weekOf: '2026-11-05' }).success).toBe(false);
    const weeks = [{ weekOf: '2026-10-29' }, { weekOf: '2026-11-05' }, { weekOf: '2026-11-12' }];
    expect(currentWeek(weeks, '2026-10-31')?.weekOf).toBe('2026-11-05');
    expect(currentWeek(weeks, '2026-11-05')?.weekOf).toBe('2026-11-05');
    expect(currentWeek(weeks, '2026-11-06')?.weekOf).toBe('2026-11-12');
    expect(currentWeek(weeks.slice(0, 1), '2026-11-20')?.weekOf).toBe('2026-10-29');
    expect(currentWeek(weeks.slice(2), '2026-10-31')).toBeNull();
    expect(currentWeek([], '2026-10-31')).toBeNull();
  });

  it('liturgy: the fixed texts and a translation, titled by default, and the default fits its own schema', () => {
    expect(liturgyFrontmatterSchema.parse(DEFAULT_LITURGY)).toEqual(DEFAULT_LITURGY);
    const rest = Object.fromEntries(
      Object.entries(DEFAULT_LITURGY).filter(([key]) => key !== 'title' && key !== 'translation'),
    );
    const parsed = liturgyFrontmatterSchema.parse(rest);
    expect(parsed.title).toBe('The fixed liturgy');
    expect(parsed.translation).toBe('kjv');
    expect(parsed.lordsPrayer.split('\n')).toHaveLength(6);
    expect(liturgyFrontmatterSchema.safeParse({ ...rest, translation: 'esv' }).success).toBe(true);
    expect(liturgyFrontmatterSchema.safeParse({ ...rest, translation: 'msg' }).success).toBe(false);
    expect(liturgyFrontmatterSchema.safeParse({ ...rest, table: '' }).success).toBe(false);
  });

  it('passage: a reference resolved to verses in a known translation', () => {
    const passage = {
      reference: 'Ephesians 1:15-23',
      translation: 'kjv',
      verses: [{ chapter: 1, verse: 15, text: 'Wherefore I also…' }],
    };
    expect(passageSchema.parse(passage)).toEqual(passage);
    expect(passageSchema.safeParse({ ...passage, verses: [] }).success).toBe(false);
    const credited = {
      ...passage,
      translation: 'esv',
      attribution: { text: 'ESV', url: 'https://www.esv.org' },
      fums: 'abc',
    };
    expect(passageSchema.parse(credited)).toEqual(credited);
  });

  it('translations: every code names its source, and the Douay-Rheims alone carries the Apocrypha', () => {
    expect(translations).toContain('esv');
    expect(translations).toContain('niv');
    for (const code of translations) {
      expect(translationInfo[code].name).toBe(translationNames[code]);
      expect(['bible-api', 'esv', 'api-bible']).toContain(translationInfo[code].source);
    }
    expect(translations.filter((code) => translationInfo[code].apocrypha)).toEqual(['dra']);
    expect(APOCRYPHA_FALLBACK).toBe('dra');
  });

  it('signup: slots with distinct labels and a capacity, an optional close, and knows when it is open', () => {
    const sheet = {
      title: 'Thursday, Nov 5',
      date: '2026-11-05',
      slots: [
        { label: 'Dinner', capacity: 1 },
        { label: 'Dessert', capacity: 2 },
      ],
      closesAt: '2026-11-05T17:00:00.000Z',
    };
    expect(signupFrontmatterSchema.parse(sheet)).toEqual(sheet);
    expect(
      signupFrontmatterSchema.safeParse({
        ...sheet,
        slots: [...sheet.slots, { label: 'dinner', capacity: 1 }],
      }).success,
    ).toBe(false);
    expect(signupFrontmatterSchema.safeParse({ ...sheet, slots: [] }).success).toBe(false);
    // A slot may say what it asks of whoever takes it; one that does not takes a name alone.
    const potluck = { ...sheet, slots: [{ label: 'Sides', capacity: 12, kind: 'food' }] };
    expect(signupFrontmatterSchema.parse(potluck)).toEqual(potluck);
    expect(
      signupFrontmatterSchema.safeParse({
        ...sheet,
        slots: [{ label: 'Sides', capacity: 1, kind: 'potluck' }],
      }).success,
    ).toBe(false);
    expect([...allergens]).toEqual(['gluten', 'dairy', 'nuts', 'soy', 'fish', 'poultry']);
    expect(
      updateClaimRequestSchema.parse({ note: ' Rolls ', contains: ['soy', 'gluten'] }),
    ).toEqual({
      note: 'Rolls',
      contains: ['gluten', 'soy'],
    });
    expect(updateClaimRequestSchema.parse({ contains: null })).toEqual({ contains: null });
    expect(updateClaimRequestSchema.safeParse({ contains: ['eggs'] }).success).toBe(false);
    expect(
      signupFrontmatterSchema.safeParse({ ...sheet, slots: [{ label: 'Dinner', capacity: 0 }] })
        .success,
    ).toBe(false);
    expect(signupOpen(sheet, new Date('2026-11-05T16:59:00Z'))).toBe(true);
    expect(signupOpen(sheet, new Date('2026-11-05T17:00:00Z'))).toBe(false);
    expect(signupOpen({ ...sheet, closesAt: undefined }, new Date('2030-01-01T00:00:00Z'))).toBe(
      true,
    );
  });

  it('event: a date, an HH:MM time, a place and a line of notes', () => {
    const meeting = { title: 'Small group', date: '2026-11-05', time: '18:30', place: 'Tyler’s' };
    expect(eventFrontmatterSchema.parse(meeting)).toEqual(meeting);
    expect(eventFrontmatterSchema.safeParse({ ...meeting, time: '6:30 pm' }).success).toBe(false);
    expect(eventFrontmatterSchema.safeParse({ ...meeting, time: '24:00' }).success).toBe(false);
    expect(
      eventFrontmatterSchema.parse({ title: 'Retreat', date: '2026-11-07' }).time,
    ).toBeUndefined();
  });

  it('registers the four in the group ring with guides, and scopes each for the claude token', () => {
    expect(documentTypes).toEqual([
      'recipe',
      'guide',
      'liturgy',
      'signup',
      'event',
      'quote',
      'verse',
      'mealplan',
    ]);
    for (const type of ['guide', 'liturgy', 'signup', 'event'] as const) {
      expect(schemaFor(type).defaultRing).toBe('group');
      expect(schemaFor(type).guide).toMatch(new RegExp(`^${type}:`));
    }
    expect(typeGuides()).toContain('renaming a slot');
    expect(agentScopes).toContain('write:events');
    expect(agentScopes).toContain('write:guides');
    expect(writeScopeFor('event')).toBe('write:events');
    expect(writeScopeFor('guide')).toBe('write:guides');
    expect(writeScopeFor('liturgy')).toBeNull();
    expect(writeScopeFor('signup')).toBe('write:signups');
    expect(parseFrontmatter('event', { title: 'x', date: '2026-11-05' })).toEqual({
      title: 'x',
      date: '2026-11-05',
    });
  });
});

describe('mealplan frontmatter', () => {
  const chiliId = '0b0f3c1e-5a57-4f0e-9d4e-2f4f4a3f9a01';
  const skilletId = '0b0f3c1e-5a57-4f0e-9d4e-2f4f4a3f9a02';
  const goneId = '0b0f3c1e-5a57-4f0e-9d4e-2f4f4a3f9a03';
  const nights = (first: unknown) => [first, ...Array.from({ length: 6 }, () => ({}))];

  it('is a week from its date: seven nights, short lists, and a title no one types', () => {
    const plan = mealPlanFrontmatterSchema.parse({ weekOf: '2026-12-20' });
    expect(plan.title).toBe('Week of 20 December 2026');
    expect(plan.dinners).toHaveLength(MEALPLAN_NIGHTS);
    expect(plan.dinners.every((night) => night.dishes.length === 0)).toBe(true);
    expect(plan).toMatchObject({ breakfast: [], lunch: [], staples: [], groceries: [] });
    expect(planDates('2026-12-28')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
    expect(mealPlanFrontmatterSchema.safeParse({ weekOf: 'Sunday' }).success).toBe(false);
    expect(mealPlanFrontmatterSchema.safeParse({ weekOf: '2026-12-20', dinners: [] }).success).toBe(
      false,
    );
  });

  it('takes a dish as a recipe with its title, or as plain words, even a bare string', () => {
    const plan = mealPlanFrontmatterSchema.parse({
      weekOf: '2026-12-20',
      dinners: nights({
        dishes: [{ text: ' Cookoff chili ', recipe: chiliId }, 'rice'],
        note: 'Double batch.',
      }),
      lunch: ['Leftovers'],
    });
    expect(plan.dinners[0]).toEqual({
      dishes: [{ text: 'Cookoff chili', recipe: chiliId }, { text: 'rice' }],
      note: 'Double batch.',
    });
    expect(plan.lunch).toEqual([{ text: 'Leftovers' }]);
    expect(dishSchema.safeParse({ text: 'x', recipe: 'chili' }).success).toBe(false);
    expect(dishSchema.safeParse('  ').success).toBe(false);
  });

  it('opens on the week that holds today, the newer of two that overlap, else the next ahead', () => {
    const weeks = [{ weekOf: '2026-12-13' }, { weekOf: '2026-12-20' }, { weekOf: '2026-12-26' }];
    expect(currentPlan(weeks, '2026-12-19')?.weekOf).toBe('2026-12-13');
    expect(currentPlan(weeks, '2026-12-20')?.weekOf).toBe('2026-12-20');
    // Saturday the 26th is the last day of one week and the first of the next, the week the start moved.
    expect(currentPlan(weeks, '2026-12-26')?.weekOf).toBe('2026-12-26');
    expect(currentPlan([{ weekOf: '2026-12-20' }], '2026-12-19')?.weekOf).toBe('2026-12-20');
    expect(currentPlan(weeks, '2027-02-01')).toBeNull();
    expect(currentPlan([], '2026-12-19')).toBeNull();
  });

  it('starts a first week on Sunday and every later one a week after the last, whatever day that was', () => {
    expect(DEFAULT_WEEK_START).toBe(0);
    expect(nextWeekOf([], '2026-12-19')).toBe('2026-12-20');
    expect(nextWeekOf([], '2026-12-20')).toBe('2026-12-20');
    expect(nextWeekOf([], '2026-12-19', 6)).toBe('2026-12-19');
    expect(nextWeekOf(['2026-12-13', '2026-12-20'], '2026-12-22')).toBe('2026-12-27');
    // The shopping day moved to Saturday once; the weeks after follow it.
    expect(nextWeekOf(['2026-12-20', '2026-12-26'], '2026-12-28')).toBe('2027-01-02');
    // Three weeks skipped: the rhythm holds and the new week is not in the past.
    expect(nextWeekOf(['2026-11-22'], '2026-12-19')).toBe('2026-12-13');
  });

  it('builds the grocery list from the planned recipes and the staples, keeping strikes and extras', () => {
    const recipes: Record<string, RecipeLines> = {
      [chiliId]: {
        title: 'Cookoff chili',
        ingredients: [
          { heading: 'Meats', items: ['2 lb chuck roast', '1 lb ground pork'] },
          { heading: null, items: ['6 cloves garlic'] },
        ],
      },
      [skilletId]: {
        title: 'Creamy garlic chicken skillet',
        ingredients: [{ heading: null, items: ['6 cloves garlic'] }],
      },
    };
    const plan = mealPlanFrontmatterSchema.parse({
      weekOf: '2026-12-20',
      dinners: [
        { dishes: [{ text: 'Chili', recipe: chiliId }, 'cornbread'] },
        { dishes: [{ text: 'Creamy garlic chicken skillet', recipe: skilletId }] },
        { dishes: [{ text: 'Chili', recipe: chiliId }] },
        {
          dishes: [
            { text: 'A recipe since deleted', recipe: '0b0f3c1e-5a57-4f0e-9d4e-2f4f4a3f9a03' },
          ],
        },
        {},
        {},
        {},
      ],
      staples: ['Milk', 'Coffee'],
      groceries: [
        { text: '6 cloves garlic', group: 'Cookoff chili', recipe: chiliId, have: true },
        { text: 'Something no longer planned', group: 'Old soup', recipe: skilletId, have: true },
        { text: 'Coffee', group: 'Staples', have: true },
        { text: 'Wrapping paper' },
      ],
    });
    // Each recipe once, in the order it is first planned; the deleted one is still planned.
    expect(plannedRecipes(plan).map((dish) => dish.recipe)).toEqual([chiliId, skilletId, goneId]);
    const list = buildGroceries(plan, (id) => recipes[id]);
    expect(list).toEqual([
      { text: '2 lb chuck roast', group: 'Cookoff chili', recipe: chiliId, have: false },
      { text: '1 lb ground pork', group: 'Cookoff chili', recipe: chiliId, have: false },
      { text: '6 cloves garlic', group: 'Cookoff chili', recipe: chiliId, have: true },
      // The same words under another recipe are another line, bought or not on its own.
      {
        text: '6 cloves garlic',
        group: 'Creamy garlic chicken skillet',
        recipe: skilletId,
        have: false,
      },
      { text: 'Milk', group: STAPLES_GROUP, have: false },
      { text: 'Coffee', group: STAPLES_GROUP, have: true },
      { text: 'Wrapping paper', have: false },
    ]);
    expect(groceryCounts(list)).toEqual({ toBuy: 5, onHand: 2 });
  });

  it('is registered in the me ring with its own write scope and a guide', () => {
    expect(schemaFor('mealplan').defaultRing).toBe('me');
    expect(schemaFor('mealplan').guide).toMatch(/^mealplan: /);
    expect(writeScopeFor('mealplan')).toBe('write:mealplans');
    expect(parseFrontmatter('mealplan', { weekOf: '2027-01-03' }).title).toBe(
      'Week of 3 January 2027',
    );
  });
});
