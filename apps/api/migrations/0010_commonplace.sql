-- 0010_commonplace: the morning page stops being written by an agent (Dec 10, 2026, at
-- Tyler's word; docs/DESIGN-VALUES.md "The morning page").
--
-- The `brief` type is gone and `quote` and `verse` arrive. A document's type is text on
-- its row, so the schema needs nothing for the new types; the data does.
--
-- 1. Every brief is deleted outright, versions included. This is the one place a version
--    row is ever deleted, and it is Tyler's explicit instruction: he does not want the
--    record of the agent-written briefs kept. A soft delete (0008's way) would have kept
--    it. The append-only triggers are lifted for these statements only, inside the
--    migration's own transaction, and restored before it commits.
-- 2. `write:briefs` comes off every agent token: the scope no longer exists, and a token
--    still carrying it would fail to parse. A token left with no scopes can do nothing,
--    which is right for one that only wrote briefs; revoke it on the Tokens screen.
-- 3. Search learns the two types: a quote's words, author and source, and a verse's
--    reference, at the weight a recipe's provenance has.
--
-- Philippians 4:8, which stood alone on the front page as the last brief, comes back as
-- the first verse in 0011, a content import like 0004.

alter table version disable trigger version_append_only;
alter table tag_change disable trigger tag_change_append_only;

update document set current_version_id = null where type = 'brief';

delete from attachment
where version_id in (
  select v.id from version v join document d on d.id = v.document_id where d.type = 'brief'
);

delete from tag_change where document_id in (select id from document where type = 'brief');

delete from version where document_id in (select id from document where type = 'brief');

delete from document where type = 'brief';

alter table version enable trigger version_append_only;
alter table tag_change enable trigger tag_change_append_only;

update agent_token
set scopes = (
  select coalesce(jsonb_agg(s), '[]'::jsonb)
  from jsonb_array_elements_text(scopes) as s
  where s <> 'write:briefs'
)
where scopes @> '["write:briefs"]'::jsonb;

create or replace function document_search_refresh() returns trigger language plpgsql as $$
declare
  v version%rowtype;
  tag_words text;
  ingredient_words text;
begin
  select * into v from version where id = new.current_version_id;

  -- "course:soup-stew" searches as "course soup stew".
  select string_agg(replace(replace(t, ':', ' '), '-', ' '), ' ')
    into tag_words
    from jsonb_array_elements_text(new.tags) as t;

  -- Recipe ingredient lines, grouped or flat; other types have none.
  select string_agg(line, ' ')
    into ingredient_words
    from jsonb_array_elements(coalesce(v.frontmatter->'ingredients', '[]'::jsonb)) as g,
         lateral (
           select case
             when jsonb_typeof(g) = 'string' then jsonb_build_array(g)
             when jsonb_typeof(g->'items') = 'array' then g->'items'
             else '[]'::jsonb
           end as items
         ) as gi,
         jsonb_array_elements_text(gi.items) as line;

  new.search :=
    setweight(to_tsvector('english', coalesce(v.frontmatter->>'title', '')), 'A') ||
    setweight(to_tsvector('english', coalesce(tag_words, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(v.frontmatter->>'provenance', '')), 'C') ||
    setweight(to_tsvector('english', coalesce(ingredient_words, '')), 'C') ||
    -- A quote's words, author and source; a verse's reference.
    setweight(to_tsvector('english', concat_ws(' ',
      v.frontmatter->>'text',
      v.frontmatter->>'author',
      v.frontmatter->>'source',
      v.frontmatter->>'reference')), 'C') ||
    setweight(to_tsvector('english', coalesce(v.body, '')), 'D');
  return new;
end;
$$;
