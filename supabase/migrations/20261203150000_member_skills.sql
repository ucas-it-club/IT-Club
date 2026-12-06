-- Issue #98: an admin-managed skill list, each member's level per skill and the
-- software they use. All of it is admin-only: visitors read none of it.
begin;

create table public.club_skills (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 100),
  name_en text not null check (length(trim(name_en)) between 2 and 100),
  created_at timestamptz not null default now()
);
alter table public.club_skills enable row level security;
create policy club_skills_read on public.club_skills for select to authenticated using (true);
create policy club_skills_insert on public.club_skills for insert to authenticated
  with check (club_private.is_editor());
create policy club_skills_update on public.club_skills for update to authenticated
  using (club_private.is_editor()) with check (club_private.is_editor());
create policy club_skills_delete on public.club_skills for delete to authenticated
  using (club_private.is_editor());

create table public.club_member_skills (
  member_id uuid not null references public.club_members(id) on delete cascade,
  skill_id uuid not null references public.club_skills(id) on delete cascade,
  level text not null check (level in ('basic', 'good', 'expert')),
  primary key (member_id, skill_id)
);
create index club_member_skills_skill on public.club_member_skills(skill_id);
alter table public.club_member_skills enable row level security;
create policy club_member_skills_read on public.club_member_skills for select to authenticated
  using (true);
-- Same rule as editing the member row itself.
create policy club_member_skills_insert on public.club_member_skills for insert to authenticated
  with check (exists (select 1 from public.club_members m where m.id = member_id
    and club_private.can_manage_member(m.committee, m.is_founder)));
create policy club_member_skills_update on public.club_member_skills for update to authenticated
  using (exists (select 1 from public.club_members m where m.id = member_id
    and club_private.can_manage_member(m.committee, m.is_founder)))
  with check (exists (select 1 from public.club_members m where m.id = member_id
    and club_private.can_manage_member(m.committee, m.is_founder)));
create policy club_member_skills_delete on public.club_member_skills for delete to authenticated
  using (exists (select 1 from public.club_members m where m.id = member_id
    and club_private.can_manage_member(m.committee, m.is_founder)));

-- Supabase grants new public tables to anon by default; visitors get nothing.
revoke all on public.club_skills, public.club_member_skills from public, anon;
grant select, insert, update, delete on public.club_skills, public.club_member_skills
  to authenticated;

-- No anon column grant, so visitors cannot read it (member_columns.sql).
alter table public.club_members
  add column software text check (length(software) <= 1000);
grant insert(software), update(software) on public.club_members to authenticated;

-- Replaces a member's software and levels in one transaction. Security invoker:
-- the member and skill policies above decide who may save.
create function public.club_save_member_skills(
  target_member uuid, member_software text, member_skills jsonb
) returns void language plpgsql set search_path = '' as $$
begin
  update public.club_members set software = nullif(trim(member_software), '')
    where id = target_member;
  if not found then
    raise exception 'permission denied for member %', target_member using errcode = '42501';
  end if;
  delete from public.club_member_skills where member_id = target_member;
  insert into public.club_member_skills(member_id, skill_id, level)
    select target_member, (item->>'skill_id')::uuid, item->>'level'
    from jsonb_array_elements(coalesce(member_skills, '[]'::jsonb)) item;
end $$;
revoke all on function public.club_save_member_skills(uuid, text, jsonb) from public, anon;
grant execute on function public.club_save_member_skills(uuid, text, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
