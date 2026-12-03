-- Issue #100: club_event_people becomes the Contribution log.
--
-- Each row is what one person did for one event. Presenters and organizers shown
-- on the Event page stay public; hours, proof, approver, the private details and
-- every hidden row are for event managers only. Outside presenters keep a null
-- member_id, so the log stays in this table instead of requiring a member.
begin;

alter table public.club_event_people
  add column details text check (length(trim(details)) between 2 and 2000),
  add column hours numeric(6, 2) check (hours > 0 and hours <= 1000),
  add column proof_url text check (proof_url ~ '^https://' and length(proof_url) <= 500),
  add column approved_by uuid references public.club_admins(id) on delete set null,
  -- Default true: existing presenters and organizers carry over shown.
  add column show_on_event_page boolean not null default true;

alter table public.club_event_people
  drop constraint club_event_people_role_check,
  add constraint club_event_people_role_check check (role in
    ('presenter', 'organizer', 'media_coverage', 'design', 'coordination')),
  -- The six-slot cap is for presenters and organizers only.
  drop constraint club_event_people_display_order_check,
  add constraint club_event_people_display_order_check check (display_order >= 0
    and (role not in ('presenter', 'organizer') or display_order <= 5)),
  -- The Event page lists only presenters and organizers.
  add constraint club_event_people_shown_role
    check (not show_on_event_page or role in ('presenter', 'organizer'));

drop policy club_event_people_read on public.club_event_people;
create policy club_event_people_read_public on public.club_event_people for select to anon
  using (show_on_event_page);
create policy club_event_people_read_admin on public.club_event_people for select to authenticated
  using (club_private.can_manage_events());

-- Visitors get the public columns only; hours, details, proof and approver stay private.
revoke select on public.club_event_people from anon;
grant select(id, event_id, member_id, role, name, name_en, bio, bio_en, linkedin_url,
  github_url, display_order, show_on_event_page) on public.club_event_people to anon;

-- Same call as #56, now carrying the Contribution fields. Rows that send their id keep
-- it and keep their approver; new rows are approved by the admin saving them.
create or replace function public.club_save_event_people(target_event uuid, people jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  approvers jsonb;
begin
  if not club_private.can_manage_events() then
    raise exception 'Event access required' using errcode='42501';
  end if;
  if jsonb_typeof(people) is distinct from 'array' then
    raise exception 'People must be an array' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_array_elements(people) p
    where p->>'role' in ('presenter', 'organizer')
    group by p->>'role' having count(*) > 6) then
    raise exception 'At most 6 presenters and 6 organizers' using errcode='22023';
  end if;
  -- Only presenters may be from outside the club. Not a table check: deleting a
  -- member nulls member_id.
  if exists(select 1 from jsonb_array_elements(people) p
    where p->>'role' is distinct from 'presenter' and nullif(p->>'member_id', '') is null) then
    raise exception 'Organizers and other contributors must be club members' using errcode='22023';
  end if;

  select coalesce(jsonb_object_agg(id::text, approved_by), '{}') into approvers
  from public.club_event_people where event_id = target_event;

  delete from public.club_event_people where event_id = target_event;
  insert into public.club_event_people(id, event_id, member_id, role, display_order,
    name, name_en, bio, bio_en, linkedin_url, github_url,
    details, hours, proof_url, approved_by, show_on_event_page)
  select case when approvers ? (p->>'id') then (p->>'id')::uuid else gen_random_uuid() end,
    target_event, nullif(p->>'member_id', '')::uuid, p->>'role',
    (row_number() over (partition by p->>'role' order by ord) - 1)::integer,
    nullif(trim(p->>'name'), ''), nullif(trim(p->>'name_en'), ''),
    nullif(trim(p->>'bio'), ''), nullif(trim(p->>'bio_en'), ''),
    nullif(trim(p->>'linkedin_url'), ''), nullif(trim(p->>'github_url'), ''),
    nullif(trim(p->>'details'), ''), nullif(p->>'hours', '')::numeric,
    nullif(trim(p->>'proof_url'), ''),
    case when approvers ? (p->>'id') then (approvers->>(p->>'id'))::uuid else auth.uid() end,
    coalesce((p->>'show_on_event_page')::boolean, p->>'role' in ('presenter', 'organizer'))
  from jsonb_array_elements(people) with ordinality as list(p, ord);
end;$$;

revoke all on function public.club_save_event_people(uuid, jsonb) from public, anon;
grant execute on function public.club_save_event_people(uuid, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
