-- 0011_import_philippians: a one-time content import, like 0004. Philippians 4:8 stood
-- alone on the front page as the last brief (deleted with the rest in 0010); it is kept
-- as the first `verse`, so the morning page is not empty on the morning this lands. Only
-- the reference: the page fetches the text. The frontmatter is validated against the
-- shared schema by a test. Idempotent: documents key on (type, slug), versions on
-- (document_id, number).

insert into document (type, slug, owner)
select 'verse', 'philippians-4-8', id from member where email = 'tyler.fuqua@icloud.com'
on conflict (type, slug) do nothing;

insert into version (document_id, number, body, frontmatter, author_member_id, summary)
select d.id, 1, '', '{"title": "Philippians 4:8", "reference": "Philippians 4:8"}'::jsonb, m.id,
  'carried over from the front page'
from document d, member m
where d.type = 'verse' and d.slug = 'philippians-4-8' and m.email = 'tyler.fuqua@icloud.com'
on conflict (document_id, number) do nothing;

update document d
set current_version_id = v.id
from version v
where d.type = 'verse' and d.slug = 'philippians-4-8' and d.current_version_id is null
  and v.document_id = d.id and v.number = 1;
