-- Issue #102: accepting a join application copies the ticked skills, so the join form's five
-- skills must be in the list. A skill an admin already added under either name is left alone.
begin;

insert into public.club_skills (name, name_en)
select name, name_en
from (values
  ('التصميم', 'Design'),
  ('مونتاج الفيديو', 'Video editing'),
  ('البرمجة', 'Programming'),
  ('التصوير', 'Photography'),
  ('التقديم', 'Presenting')
) as seed(name, name_en)
where not exists (
  select 1 from public.club_skills s
  where trim(s.name) = seed.name or lower(trim(s.name_en)) = lower(seed.name_en)
);

commit;
