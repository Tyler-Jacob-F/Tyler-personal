import type { PGlite } from '@electric-sql/pglite';
import { verseFrontmatterSchema } from '@the-keep/shared';
import { migrate, readMigrationFiles } from '../src/lib/migrate.js';
import { migrationsDir, pgliteRunner } from './helpers/pglite.js';

async function freshPglite(): Promise<PGlite> {
  const { PGlite } = await import('@electric-sql/pglite');
  return new PGlite();
}

describe('migration runner', () => {
  it('applies the real migration files once, in order, and records them', async () => {
    const pg = await freshPglite();
    const runner = pgliteRunner(pg);
    const files = await readMigrationFiles(migrationsDir);
    const names = [
      '0001_spine.sql',
      '0002_admin_member.sql',
      '0003_version_authored_at.sql',
      '0004_import_chili_lineage.sql',
      '0005_tag_change.sql',
      '0006_search.sql',
      '0007_group.sql',
      '0008_guide.sql',
      '0009_claim_detail.sql',
      '0010_commonplace.sql',
      '0011_import_philippians.sql',
    ];
    expect(files.map((f) => f.name)).toEqual(names);

    const first = await migrate(runner, files);
    expect(first).toEqual(names);

    const second = await migrate(runner, files);
    expect(second).toEqual([]);

    const recorded = await pg.query<{ name: string }>(
      'select name from schema_migration order by name',
    );
    expect(recorded.rows.map((r) => r.name)).toEqual(names);

    const tables = await pg.query<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema = 'public' order by table_name",
    );
    expect(tables.rows.map((r) => r.table_name)).toEqual([
      'agent_token',
      'attachment',
      'device',
      'document',
      'group_link',
      'member',
      'schema_migration',
      'signup_claim',
      'tag_change',
      'version',
    ]);
    await pg.close();
  });

  it('seeds exactly one admin member', async () => {
    const pg = await freshPglite();
    await migrate(pgliteRunner(pg), await readMigrationFiles(migrationsDir));
    const admins = await pg.query<{ email: string; role: string }>(
      'select email, role from member',
    );
    expect(admins.rows).toEqual([{ email: 'tyler.fuqua@icloud.com', role: 'admin' }]);
    await pg.close();
  });

  it('rolls a failing file back and records nothing for it', async () => {
    const pg = await freshPglite();
    const runner = pgliteRunner(pg);
    const files = [
      { name: '0001_ok.sql', sql: 'create table ok (id int);' },
      { name: '0002_bad.sql', sql: 'create table bad (id int); select * from missing;' },
    ];
    await expect(migrate(runner, files)).rejects.toThrow(/0002_bad.sql failed/);
    const recorded = await pg.query<{ name: string }>('select name from schema_migration');
    expect(recorded.rows.map((r) => r.name)).toEqual(['0001_ok.sql']);
    const bad = await pg.query("select to_regclass('bad') as t");
    expect(bad.rows[0]).toEqual({ t: null });
    await pg.close();
  });
});

describe('0001_spine', () => {
  it('keeps version rows append-only', async () => {
    const pg = await freshPglite();
    await migrate(pgliteRunner(pg), await readMigrationFiles(migrationsDir));
    const member = await pg.query<{ id: string }>('select id from member limit 1');
    const doc = await pg.query<{ id: string }>(
      "insert into document (type, slug, owner) values ('recipe', 'chili', $1) returning id",
      [member.rows[0]!.id],
    );
    const version = await pg.query<{ id: string }>(
      "insert into version (document_id, number, body, frontmatter, author_member_id) values ($1, 1, 'x', '{}', $2) returning id",
      [doc.rows[0]!.id, member.rows[0]!.id],
    );
    const id = version.rows[0]!.id;
    await expect(pg.query("update version set body = 'y' where id = $1", [id])).rejects.toThrow(
      /append-only/,
    );
    await expect(pg.query('delete from version where id = $1', [id])).rejects.toThrow(
      /append-only/,
    );
    await pg.close();
  });

  it('requires exactly one author on a version', async () => {
    const pg = await freshPglite();
    await migrate(pgliteRunner(pg), await readMigrationFiles(migrationsDir));
    const member = await pg.query<{ id: string }>('select id from member limit 1');
    const doc = await pg.query<{ id: string }>(
      "insert into document (type, slug, owner) values ('recipe', 'chili', $1) returning id",
      [member.rows[0]!.id],
    );
    await expect(
      pg.query(
        "insert into version (document_id, number, body, frontmatter) values ($1, 1, 'x', '{}')",
        [doc.rows[0]!.id],
      ),
    ).rejects.toThrow(/check constraint/);
    await pg.close();
  });
});

describe('0007_group', () => {
  it('lets a member have no email, admits the colead role and refuses any other', async () => {
    const pg = await freshPglite();
    await migrate(pgliteRunner(pg), await readMigrationFiles(migrationsDir));
    await pg.query("insert into member (role, display_name) values ('group', 'Oscar')");
    await pg.query(
      "insert into member (email, role, display_name) values ('kelly@example.com', 'colead', 'Kelly')",
    );
    await expect(
      pg.query("insert into member (role, display_name) values ('owner', 'X')"),
    ).rejects.toThrow(/member_role_check/);
    await expect(
      pg.query(
        "insert into member (email, role, display_name) values ('kelly@example.com', 'group', 'Kelly 2')",
      ),
    ).rejects.toThrow(/unique/);
    const admin = await pg.query<{ email: string | null; claimed_at: string | null }>(
      "select email, claimed_at from member where role = 'admin'",
    );
    expect(admin.rows).toEqual([{ email: 'tyler.fuqua@icloud.com', claimed_at: null }]);
    await pg.close();
  });

  it('holds the group to one active link and one claim per member per slot', async () => {
    const pg = await freshPglite();
    await migrate(pgliteRunner(pg), await readMigrationFiles(migrationsDir));
    const member = await pg.query<{ id: string }>('select id from member limit 1');
    const owner = member.rows[0]!.id;
    await pg.query("insert into group_link (secret_hash, created_by) values ('a', $1)", [owner]);
    await expect(
      pg.query("insert into group_link (secret_hash, created_by) values ('b', $1)", [owner]),
    ).rejects.toThrow(/group_link_active_idx/);
    await pg.query('update group_link set rotated_at = now()');
    await pg.query("insert into group_link (secret_hash, created_by) values ('b', $1)", [owner]);

    const doc = await pg.query<{ id: string }>(
      "insert into document (type, slug, owner, ring) values ('signup', 'thursday', $1, 'group') returning id",
      [owner],
    );
    const claim = `insert into signup_claim (document_id, slot, member_id) values ($1, 'Dessert', $2)`;
    await pg.query(claim, [doc.rows[0]!.id, owner]);
    await expect(pg.query(claim, [doc.rows[0]!.id, owner])).rejects.toThrow(/unique/);
    await pg.close();
  });
});

describe('0010_commonplace', () => {
  it('deletes every brief outright, strips write:briefs, keeps the rest append-only and imports the first verse', async () => {
    const pg = await freshPglite();
    const runner = pgliteRunner(pg);
    const files = await readMigrationFiles(migrationsDir);
    await migrate(
      runner,
      files.filter((f) => f.name < '0010'),
    );
    const member = (await pg.query<{ id: string }>('select id from member limit 1')).rows[0]!.id;
    const token = (
      await pg.query<{ id: string }>(
        `insert into agent_token (name, secret_hash, scopes) values ('muse', 'x', '["read:documents","write:briefs"]') returning id`,
      )
    ).rows[0]!.id;
    for (const [type, slug] of [
      ['brief', 'brief-for-2026-12-02'],
      ['recipe', 'kept'],
    ]) {
      const doc = (
        await pg.query<{ id: string }>(
          'insert into document (type, slug, owner) values ($1, $2, $3) returning id',
          [type, slug, member],
        )
      ).rows[0]!.id;
      for (const number of [1, 2]) {
        const version = await pg.query<{ id: string }>(
          `insert into version (document_id, number, body, frontmatter, author_agent_token_id) values ($1, $2, 'x', '{"title":"t"}', $3) returning id`,
          [doc, number, token],
        );
        await pg.query('update document set current_version_id = $1 where id = $2', [
          version.rows[0]!.id,
          doc,
        ]);
      }
      await pg.query(
        `insert into tag_change (document_id, tags, author_agent_token_id) values ($1, '["a"]', $2)`,
        [doc, token],
      );
    }

    await migrate(runner, files);

    const types = await pg.query<{ type: string; n: number }>(
      `select d.type, count(v.id)::int as n from document d left join version v on v.document_id = d.id
       where d.slug <> 'steves-famous-chili' and d.slug <> 'tylers-chili' group by d.type order by d.type`,
    );
    expect(types.rows).toEqual([
      { type: 'recipe', n: 2 },
      { type: 'verse', n: 1 },
    ]);
    expect((await pg.query('select 1 from tag_change')).rows).toHaveLength(1);
    const scopes = await pg.query<{ scopes: string[] }>('select scopes from agent_token');
    expect(scopes.rows[0]!.scopes).toEqual(['read:documents']);

    // The imported verse is current, fits its schema, and is findable by its reference.
    const verse = await pg.query<{ frontmatter: unknown; found: boolean }>(
      `select v.frontmatter, d.search @@ websearch_to_tsquery('english', 'philippians') as found
       from document d join version v on v.id = d.current_version_id where d.type = 'verse'`,
    );
    expect(verse.rows).toEqual([
      { frontmatter: { title: 'Philippians 4:8', reference: 'Philippians 4:8' }, found: true },
    ]);
    expect(verseFrontmatterSchema.parse(verse.rows[0]!.frontmatter)).toEqual(
      verse.rows[0]!.frontmatter,
    );

    // The triggers are back: what is left is still append-only.
    await expect(pg.query('delete from version')).rejects.toThrow(/append-only/);
    await expect(pg.query('delete from tag_change')).rejects.toThrow(/append-only/);
    await pg.close();
  });
});
