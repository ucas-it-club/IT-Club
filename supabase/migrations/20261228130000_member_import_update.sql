-- Issue #99: the import also updates members, matched by student ID.
--
-- Each row is one new member (no id) or a patch for one member (id and student_id). A blank or
-- missing key never changes a stored value, and nothing is deleted. All rows save or none do.
-- Security invoker, as before, so the member, history, skill and private-detail policies decide.
--
-- The old add-only payload is still accepted, so the live site keeps working.
begin;

create or replace function public.club_import_members(members jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  m jsonb;
  r public.club_members;
  p public.club_member_private;
  target uuid;
  pos text;
  unit text;
  open_pos text;
  open_unit text;
begin
  if jsonb_typeof(members) is distinct from 'array' or jsonb_array_length(members) > 500 then
    raise exception 'import_invalid';
  end if;
  for m in select value from jsonb_array_elements(members) loop
    target := (m->>'id')::uuid;
    select coalesce(jsonb_object_agg(key, value), '{}') into m
      from jsonb_each(m) where trim(value #>> '{}') <> '';
    r := jsonb_populate_record(null::public.club_members, m);
    p := jsonb_populate_record(null::public.club_member_private, m);
    pos := m->>'position';
    unit := m->>'position_committee';

    if target is null then
      insert into public.club_members(title, title_en, description, description_en, committee,
          is_founder, student_id, show_on_team, profile_enabled, joined_on)
        values (r.title, r.title_en, coalesce(r.description, 'عضو في نادي تكنولوجيا المعلومات'),
          coalesce(r.description_en, 'UCAS IT Club member'), r.committee, false, r.student_id,
          false, false, r.joined_on)
        returning id into target;
      -- The insert already opened a 'member' row for the committee.
      if pos is not null then
        update public.club_member_history set position = pos, committee = unit
          where member_id = target and kind = 'role' and to_date is null;
        if not found then
          insert into public.club_member_history(member_id, kind, committee, position, from_date)
            values (target, 'role', unit, pos, coalesce(r.joined_on, current_date));
        end if;
      end if;
    elsif pos is not null then
      -- The preview may be out of date: never replace a position it did not show.
      select position, committee into open_pos, open_unit from public.club_member_history
        where member_id = target and kind = 'role' and to_date is null;
      if open_pos is distinct from m->>'from_position'
          or open_unit is distinct from m->>'from_committee' then
        raise exception 'import_position_changed %', r.student_id;
      end if;
      insert into public.club_member_history(member_id, kind, committee, position, from_date)
        values (target, 'role', unit, pos, current_date);
    end if;

    -- After the history, which rewrites role and role_en: a title in the file wins.
    update public.club_members t set
      title = coalesce(r.title, t.title),
      title_en = coalesce(r.title_en, t.title_en),
      description = coalesce(r.description, t.description),
      description_en = coalesce(r.description_en, t.description_en),
      role = coalesce(r.role, t.role),
      role_en = coalesce(r.role_en, t.role_en),
      email = coalesce(r.email, t.email),
      member_status = coalesce(r.member_status, t.member_status),
      certificate_name_en = coalesce(r.certificate_name_en, t.certificate_name_en),
      campus_branch = coalesce(r.campus_branch, t.campus_branch),
      major = coalesce(r.major, t.major),
      graduation_year = coalesce(r.graduation_year, t.graduation_year),
      joined_on = coalesce(r.joined_on, t.joined_on),
      github_url = coalesce(r.github_url, t.github_url),
      linkedin_url = coalesce(r.linkedin_url, t.linkedin_url),
      behance_url = coalesce(r.behance_url, t.behance_url),
      software = coalesce(r.software, t.software)
      where t.id = target and t.student_id is not distinct from r.student_id;
    -- RLS turns a forbidden update into no row, and the preview may be out of date.
    if not found then
      raise exception 'import_member_not_updated %', r.student_id using errcode = '42501';
    end if;

    if num_nonnulls(p.whatsapp, p.shirt_size, p.equipment, p.notes) > 0 then
      insert into public.club_member_private as s(member_id, whatsapp, shirt_size, equipment, notes)
        values (target, p.whatsapp, p.shirt_size, p.equipment, p.notes)
        on conflict (member_id) do update set
          whatsapp = coalesce(excluded.whatsapp, s.whatsapp),
          shirt_size = coalesce(excluded.shirt_size, s.shirt_size),
          equipment = coalesce(excluded.equipment, s.equipment),
          notes = coalesce(excluded.notes, s.notes),
          updated_at = now();
    end if;

    insert into public.club_member_skills(member_id, skill_id, level)
      select target, (item->>'skill_id')::uuid, item->>'level'
      from jsonb_array_elements(coalesce(m->'skills', '[]')) item
      on conflict (member_id, skill_id) do update set level = excluded.level;
  end loop;
  return jsonb_array_length(members);
end;
$$;

notify pgrst, 'reload schema';
commit;
