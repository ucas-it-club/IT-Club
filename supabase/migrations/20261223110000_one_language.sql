-- Issue #76: one language of each Arabic/English pair is enough. An empty side is stored as
-- null, so the existing length checks still apply to a filled one. Those trim plain spaces
-- only, so each pair must also hold a character that is not a tab, newline or no-break space.
-- No row changes.
begin;

alter table public.club_members
  alter column title drop not null,
  alter column title_en drop not null,
  alter column description drop not null,
  alter column description_en drop not null,
  add constraint club_members_title_one check (coalesce(title, '') || coalesce(title_en, '') ~ '[^\s\xa0]'),
  add constraint club_members_description_one check (coalesce(description, '') || coalesce(description_en, '') ~ '[^\s\xa0]');

alter table public.club_news
  alter column title drop not null,
  alter column title_en drop not null,
  alter column description drop not null,
  alter column description_en drop not null,
  add constraint club_news_title_one check (coalesce(title, '') || coalesce(title_en, '') ~ '[^\s\xa0]'),
  add constraint club_news_description_one check (coalesce(description, '') || coalesce(description_en, '') ~ '[^\s\xa0]');

alter table public.club_events
  alter column title drop not null,
  alter column title_en drop not null,
  alter column description drop not null,
  alter column description_en drop not null,
  add constraint club_events_title_one check (coalesce(title, '') || coalesce(title_en, '') ~ '[^\s\xa0]'),
  add constraint club_events_description_one check (coalesce(description, '') || coalesce(description_en, '') ~ '[^\s\xa0]'),
  -- Time, duration and type still come together; either language counts as the type.
  drop constraint club_events_details,
  add constraint club_events_details check (
    num_nulls(event_time, duration_minutes, coalesce(event_type, event_type_en)) in (0, 3)),
  add constraint club_events_event_type_one check (num_nonnulls(event_type, event_type_en) = 0
    or coalesce(event_type, '') || coalesce(event_type_en, '') ~ '[^\s\xa0]');

alter table public.club_partners
  alter column title drop not null,
  alter column title_en drop not null,
  alter column description drop not null,
  alter column description_en drop not null,
  add constraint club_partners_title_one check (coalesce(title, '') || coalesce(title_en, '') ~ '[^\s\xa0]'),
  add constraint club_partners_description_one check (coalesce(description, '') || coalesce(description_en, '') ~ '[^\s\xa0]');

alter table public.club_achievements
  alter column title drop not null,
  alter column title_en drop not null,
  alter column summary drop not null,
  alter column summary_en drop not null,
  add constraint club_achievements_title_one check (coalesce(title, '') || coalesce(title_en, '') ~ '[^\s\xa0]'),
  add constraint club_achievements_summary_one check (coalesce(summary, '') || coalesce(summary_en, '') ~ '[^\s\xa0]');

alter table public.club_skills
  alter column name drop not null,
  alter column name_en drop not null,
  add constraint club_skills_name_one check (coalesce(name, '') || coalesce(name_en, '') ~ '[^\s\xa0]');

-- As in 20261203170000_member_import.sql, except that a blank name is stored as null.
create or replace function public.club_import_members(members jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  m jsonb;
  new_id uuid;
begin
  if jsonb_typeof(members) is distinct from 'array' or jsonb_array_length(members) > 500 then
    raise exception 'import_invalid';
  end if;
  for m in select value from jsonb_array_elements(members) loop
    insert into public.club_members(title, title_en, description, description_en, role, role_en,
        committee, is_founder, email, student_id, show_on_team, profile_enabled)
      values (nullif(trim(m->>'title'), ''), nullif(trim(m->>'title_en'), ''),
        'عضو في نادي تكنولوجيا المعلومات', 'UCAS IT Club member',
        nullif(trim(m->>'role'), ''), nullif(trim(m->>'role_en'), ''),
        m->>'committee', false, nullif(trim(m->>'email'), ''), nullif(trim(m->>'student_id'), ''),
        false, false)
      returning id into new_id;
    if coalesce(trim(m->>'whatsapp'), '') <> '' then
      insert into public.club_member_private(member_id, whatsapp)
        values (new_id, trim(m->>'whatsapp'));
    end if;
  end loop;
  return jsonb_array_length(members);
end;
$$;

notify pgrst, 'reload schema';
commit;
