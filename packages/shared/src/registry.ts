import type { z } from 'zod';
import { type DocumentType, documentTypeSchema, type Ring, tagsSchema } from './document.js';
import type { FrontmatterBase } from './types/base.js';
import { eventFrontmatterSchema } from './types/event.js';
import { guideFrontmatterSchema } from './types/guide.js';
import { liturgyFrontmatterSchema } from './types/liturgy.js';
import { mealPlanFrontmatterSchema } from './types/mealplan.js';
import { quoteFrontmatterSchema } from './types/quote.js';
import { recipeTagsSchema, recipeTaxonomyGuide } from './types/recipe-taxonomy.js';
import { recipeFrontmatterSchema } from './types/recipe.js';
import { signupFrontmatterSchema } from './types/signup.js';
import { verseFrontmatterSchema } from './types/verse.js';

export interface TypeDefinition {
  /** Frontmatter schema; the single source of truth for client, server and MCP. */
  schema: z.ZodType<FrontmatterBase>;
  /** Tags the type accepts on its document envelope; the plain tag rules unless the type has a vocabulary. */
  tags: z.ZodType<string[], unknown>;
  /** Ring a new document of this type starts in (docs/DESIGN.md "Domain model"). */
  defaultRing: Ring;
  /** How to write this type's frontmatter and body, in a paragraph a model can follow. */
  guide: string;
}

const registry: Record<DocumentType, TypeDefinition> = {
  recipe: {
    schema: recipeFrontmatterSchema,
    tags: recipeTagsSchema,
    defaultRing: 'me',
    guide:
      'recipe: frontmatter is { title, ingredients, activeMinutes?, totalMinutes?, serves?, ' +
      'provenance?, proven? }. `ingredients` is a list of groups, each { heading, items }: ' +
      'heading is a string such as "Meats (3 lb total)" or null for an unnamed group, items are ' +
      'free-text lines such as "1½ Tbsp toasted cumin" with the amount kept in the text. ' +
      'activeMinutes is hands-on time, totalMinutes start to table, serves a whole number; ' +
      'leave them out unless the source states them and never invent a number. provenance is ' +
      'one line on where it came from ("Steve’s card, 2014"). proven is { count, last? } ' +
      'when this version has been cooked (last as YYYY-MM-DD); leave it out for an untested ' +
      'version. The body is the method in markdown, with any headnote or notes as prose. ' +
      recipeTaxonomyGuide(),
  },
  guide: {
    schema: guideFrontmatterSchema,
    tags: tagsSchema,
    defaultRing: 'group',
    guide:
      'guide: the small group’s guide for one week, what changes in Redeemer’s printed guide ' +
      'and nothing that repeats. frontmatter is { title, weekOf, series?, week?, opening, ' +
      'readings, reflection?, questions, closing, source? }: weekOf is the Thursday it is for ' +
      '(YYYY-MM-DD); series the printed series ("Sanctuary") and week its number in it (4); ' +
      'title the week’s title ("A school for the formation of the saints"); opening and ' +
      'closing are lists of { voice, text } with voice "leader" or "people", in the order ' +
      'said, a collect being one leader line ending "Amen."; readings a list of references ' +
      'as the guide prints them ("Ephesians 1:15–23", "Psalm 122"), which the page resolves ' +
      'to text; reflection the one sentence over the questions; questions a list of plain ' +
      'strings, one per question, without numbers; source the credit line ("Redeemer’s ' +
      'Sanctuary guide, week four · Fall 2026"). Leave out the collect before the reading, ' +
      'the songbook line, the Lord’s Prayer and the final collect: the liturgy document ' +
      'carries those every week. The body is unused. One document per week: ' +
      'list_documents with type guide first and add a version to that week’s if it already ' +
      'exists. Documents of this type start in the group ring, where every member reads them.',
  },
  liturgy: {
    schema: liturgyFrontmatterSchema,
    tags: tagsSchema,
    defaultRing: 'group',
    guide:
      'liturgy: the group’s one settings document, the fixed liturgy that repeats every ' +
      'week, the translation the readings open in until a reader picks another, and the ' +
      'standing meeting (meetsAt ' +
      'HH:MM, place). frontmatter is { title?, translation, table, beforeReading, songbook, ' +
      'lordsPrayer, closing, meetsAt?, place? }. One document, kept by the admin and co-leads ' +
      'in the group UI; no agent scope writes it. The calendar’s events are the nights that ' +
      'differ from it.',
  },
  signup: {
    schema: signupFrontmatterSchema,
    tags: tagsSchema,
    defaultRing: 'group',
    guide:
      'signup: a sheet of slots for a Thursday ("Dinner", "Dessert", "Drinks"). frontmatter ' +
      'is { title, date, slots, closesAt? }: date is the Thursday (YYYY-MM-DD); slots is a ' +
      'list of { label, capacity, kind? } with distinct labels and a whole-number capacity of ' +
      '1 or more; kind is what the slot asks of whoever takes it: "food" (what they are ' +
      'bringing, and which of the group’s allergens it contains), "item" (what they are ' +
      'bringing: drinks, a game) or left out for a slot that takes a name and nothing more; ' +
      'closesAt is an ISO timestamp after which members can no longer take or release ' +
      'a slot. Claims are rows keyed by the slot’s label, not versions: renaming a slot ' +
      'orphans its claims, so add a slot rather than rename one. The body is optional notes ' +
      'in markdown. Written by the admin and co-leads only; no agent scope writes a signup.',
  },
  event: {
    schema: eventFrontmatterSchema,
    tags: tagsSchema,
    defaultRing: 'group',
    guide:
      'event: one meeting on the group’s calendar. frontmatter is { title, date, time?, ' +
      'place?, notes? }: date YYYY-MM-DD; time 24-hour HH:MM in Richmond’s own clock, left ' +
      'out for an all-day note; place one line ("Tyler’s"); notes one line ("bring a chair"). ' +
      'The body is optional longer markdown. The calendar is the list of upcoming events, ' +
      'so one document per meeting; list_documents with type event before creating one so a ' +
      'moved meeting gets a version, not a twin. Documents of this type start in the group ' +
      'ring.',
  },
  quote: {
    schema: quoteFrontmatterSchema,
    tags: tagsSchema,
    defaultRing: 'me',
    guide:
      'quote: a quote Tyler wants to keep; the morning page shows one a day, drawn by date in ' +
      'code. frontmatter is { text, author?, source?, title? }: text is the quote itself, ' +
      'exactly as written, plain prose without surrounding quotation marks, line breaks kept ' +
      'for verse; author the name as a book prints it ("C. S. Lewis"), left out when no one ' +
      'knows; source the work and year when known ("Mere Christianity, 1952"). Never ' +
      'paraphrase, never guess an attribution: leave author or source out rather than ' +
      'invent one. Title defaults from the author and the opening words. The body is an ' +
      'optional note on why it was kept. One document per quote: search_documents with type ' +
      'quote first so a quote already kept is not added twice. Only add a quote Tyler asks ' +
      'you to keep.',
  },
  verse: {
    schema: verseFrontmatterSchema,
    tags: tagsSchema,
    defaultRing: 'me',
    guide:
      'verse: a passage of Scripture Tyler wants to keep; the morning page shows one a day, ' +
      'drawn by date in code. frontmatter is { reference, title? }: reference is one verse, ' +
      'a range or a whole chapter as a Bible gives it ("Philippians 4:8", "Romans 8:38–39", ' +
      '"Psalm 121", "Psalm 119:1–8, 33–40"), one book per document. Never include the text: ' +
      'the page fetches it from the reference in the reader’s translation. Title defaults ' +
      'to the reference. The body is an optional note on why it was kept. One document per ' +
      'passage: list_documents with type verse first. Only add a passage Tyler asks you to ' +
      'keep.',
  },
  mealplan: {
    schema: mealPlanFrontmatterSchema,
    tags: tagsSchema,
    defaultRing: 'me',
    guide:
      'mealplan: one week of meals for Tyler’s household. frontmatter is { weekOf, dinners, ' +
      'breakfast, lunch, staples, groceries, title? }: weekOf is the first day of the week ' +
      '(YYYY-MM-DD; a Sunday unless the last plan started on another day, in which case ' +
      'follow it: the next week is the last weekOf plus seven days). dinners is exactly seven ' +
      'nights in order from weekOf, each { dishes, note? }: dishes is a short list of ' +
      '{ text, recipe? }, the main first, where recipe is the id of a recipe document and ' +
      'text its title as list_documents gives it, or text alone for anything that is not a ' +
      'recipe ("Leftovers", "rice", "Out"); an unplanned night is { dishes: [] }; note is one ' +
      'line for the fridge ("Busy evening: in the oven by 5:15"). breakfast and lunch are ' +
      'short lists of dishes on offer that week, not one per day. staples are the lines ' +
      'bought every week ("Milk", "Eggs"). groceries is the shopping list, a snapshot saved ' +
      'with the plan: a list of { text, group?, recipe?, have } where text is one line with ' +
      'its amount in the words, group the heading it sits under (a recipe’s title, ' +
      '"Staples", an aisle), recipe the id of the recipe it came from and have true once ' +
      'Tyler has struck it as already in the kitchen. Prefer recipes The Keep already has ' +
      '(search_documents with type recipe; the effort:weeknight and flag:kid-approved tags ' +
      'help) and never invent a recipe id. When asked to tidy the grocery list you may merge ' +
      'lines for the same thing and regroup them, keeping every have that is true; do not ' +
      'track a pantry or guess what is on hand. Leave breakfast, lunch and staples as the ' +
      'last week had them unless asked. Title defaults to "Week of <date>". The body is ' +
      'unused. One document per week: list_documents with type mealplan first and add a ' +
      'version to that week’s if it exists.',
  },
};

/** Every type's guide, for tool descriptions. */
export function typeGuides(): string {
  return Object.values(registry)
    .map((definition) => definition.guide)
    .join('\n');
}

/** Look a type up. Throws on an unknown type so a typo never reaches the database. */
export function schemaFor(type: string): TypeDefinition {
  return registry[documentTypeSchema.parse(type)];
}

export function isDocumentType(type: string): type is DocumentType {
  return documentTypeSchema.safeParse(type).success;
}

/**
 * Validate frontmatter against its type's schema. Returns the parsed (trimmed, defaulted)
 * value so what is stored is exactly what the schema allows.
 */
export function parseFrontmatter(type: string, frontmatter: unknown): FrontmatterBase {
  return schemaFor(type).schema.parse(frontmatter);
}

/** Validate a tag set against the type's vocabulary, returning it normalized. */
export function parseTags(type: string, tags: unknown): string[] {
  return schemaFor(type).tags.parse(tags);
}
