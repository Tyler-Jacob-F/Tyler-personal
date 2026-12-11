import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  type ListDocumentsResponse,
  listDocumentsResponseSchema,
  verseFrontmatterSchema,
} from '@the-keep/shared';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '../src/db/schema.js';
import { build } from '../src/handlers/documents.js';
import { bodyOf, fakeEvent } from './helpers/event.js';
import { migratedPglite, migrationsDir } from './helpers/pglite.js';

const file = path.join(migrationsDir, '0011_import_philippians.sql');

/** The morning page's first morning: one verse, no quotes, as the API serves them. */
describe('0011_import_philippians', () => {
  it('leaves one verse and no quotes, served whole through the list the page asks for', async () => {
    const pg = await migratedPglite({ includeImports: true });
    const db = drizzle(pg, { schema });
    const list = async (type: string) => {
      const res = await build(db)(
        fakeEvent({ method: 'GET', route: '/api/documents', query: { type, limit: '500' } }),
      );
      expect(res.statusCode).toBe(200);
      return listDocumentsResponseSchema.parse(bodyOf<ListDocumentsResponse>(res)).items;
    };

    const verses = await list('verse');
    expect(verses).toHaveLength(1);
    expect(verses[0]!.document).toMatchObject({ type: 'verse', ring: 'me' });
    expect(verses[0]!.document.currentVersionId).toBe(verses[0]!.version.id);
    expect(verseFrontmatterSchema.parse(verses[0]!.version.frontmatter)).toEqual({
      title: 'Philippians 4:8',
      reference: 'Philippians 4:8',
    });
    expect(verses[0]!.version.author.name).toBe('Tyler');
    expect(await list('quote')).toEqual([]);

    // Running the import again changes nothing.
    await pg.exec(await readFile(file, 'utf8'));
    expect(await list('verse')).toHaveLength(1);
  });
});
