-- Issue #55: bulk member import, and only super admins delete members.
begin;

-- Saves every row or none. Security invoker, so RLS still decides: an admin inserts only
-- members of committees they manage (can_manage_member), and only super admins write
-- WhatsApp (club_member_private). Imported members stay off the team page, and their profile
-- pages stay closed, until switched on.
-- The CSV has no description, which the table requires, so a fixed one stands in.
create function public.club_import_members(members jsonb) returns integer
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
      values (trim(m->>'title'), trim(m->>'title_en'), 'عضو في نادي تكنولوجيا المعلومات',
        'UCAS IT Club member', nullif(trim(m->>'role'), ''), nullif(trim(m->>'role_en'), ''),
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
revoke all on function public.club_import_members(jsonb) from public, anon;
grant execute on function public.club_import_members(jsonb) to authenticated;

-- Deleting a member is super-admin only; others switch the status to alumni or withdrawn.
drop policy club_members_delete on public.club_members;
create policy club_members_delete on public.club_members for delete to authenticated
  using (club_private.is_super());

notify pgrst, 'reload schema';
commit;
