-- Issue #97: one Committees list, and dated Committee/position and Development team rows.
--
-- The open rows are the truth. club_members.committee, is_founder, role and role_en stay as a
-- copy the database keeps in step, because the live site, RLS and the import read them:
--   * a change to the rows rewrites the copy;
--   * a write to committee or is_founder (the old admin, the import, a new member) writes rows.
begin;

-- Fixed ids: roles, the join form and the import depend on them, so only the names change.
create table public.club_committees (
  id text primary key,
  name_ar text not null check (length(trim(name_ar)) between 2 and 100),
  name_en text not null check (length(trim(name_en)) between 2 and 100),
  display_order integer not null
);
insert into public.club_committees values
  ('media', 'الإعلام', 'Media', 1),
  ('relations', 'العلاقات العامة', 'Public relations', 2),
  ('activities', 'الأنشطة', 'Activities', 3);
alter table public.club_committees enable row level security;
create policy club_committees_read on public.club_committees for select using (true);
create policy club_committees_update on public.club_committees for update to authenticated
  using (club_private.is_editor()) with check (club_private.is_editor());
revoke all on public.club_committees from public, anon, authenticated;
grant select on public.club_committees to anon, authenticated;
grant update (name_ar, name_en) on public.club_committees to authenticated;

-- kind 'role' is the Committee and position; 'development' is Development team membership.
-- A row with no to_date is open. President and vice president belong to no Committee.
create table public.club_member_history (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.club_members(id) on delete cascade,
  kind text not null check (kind in ('role', 'development')),
  committee text references public.club_committees(id),
  position text check (position in ('president', 'vice_president', 'head', 'deputy', 'member')),
  -- Null only on carried-over rows of members with no join date.
  from_date date,
  to_date date,
  constraint club_member_history_dates check (to_date >= from_date),
  constraint club_member_history_shape check (
    case
      when kind = 'development' then committee is null and position is null
      when position is null then false
      when position in ('president', 'vice_president') then committee is null
      else committee is not null
    end)
);
create unique index club_member_history_open
  on public.club_member_history (member_id, kind) where to_date is null;
create index club_member_history_member on public.club_member_history (member_id);

-- A member can now have no current Committee (the last row was ended).
alter table public.club_members alter column committee drop not null;

-- Carry over what is there. The copy columns are not touched, so titles stay as typed.
insert into public.club_member_history (member_id, kind, committee, position, from_date)
select id, 'role', committee, 'member', joined_on from public.club_members
where committee in ('media', 'relations', 'activities') and not is_founder;

insert into public.club_member_history (member_id, kind, from_date)
select id, 'development', joined_on from public.club_members where committee = 'development';

-- Board members: only titles that name an officer. "نائب رئيس" is tested before "رئيس".
-- Any other Board title gets no row and keeps showing as before, until an admin adds one.
insert into public.club_member_history (member_id, kind, position, from_date)
select id, 'role',
  case
    when trim(coalesce(role_en, '')) ~* 'vice[ -]president' or trim(coalesce(role, '')) ~ '^نائبة? رئيسة? النادي'
      then 'vice_president'
    else 'president'
  end,
  joined_on
from public.club_members
where (is_founder or committee = 'administrative')
  and (trim(coalesce(role_en, '')) ~* '^((club )?(vice[ -])?president)'
    or trim(coalesce(role, '')) ~ '^(نائبة? )?رئيسة? النادي');

alter table public.club_member_history enable row level security;
create policy club_member_history_read on public.club_member_history for select to authenticated
  using (exists (select 1 from public.club_admins a where a.id = auth.uid()));
-- The admin must manage the member as they are now, and the row being written.
create policy club_member_history_insert on public.club_member_history for insert to authenticated
  with check (
    exists (select 1 from public.club_members m where m.id = member_id
      and club_private.can_manage_member(m.committee, m.is_founder))
    and (kind = 'development'
      or club_private.can_manage_member(committee, position in ('president', 'vice_president', 'head'))));
create policy club_member_history_update on public.club_member_history for update to authenticated
  using (
    exists (select 1 from public.club_members m where m.id = member_id
      and club_private.can_manage_member(m.committee, m.is_founder))
    and (kind = 'development'
      or club_private.can_manage_member(committee, position in ('president', 'vice_president', 'head'))))
  with check (
    exists (select 1 from public.club_members m where m.id = member_id
      and club_private.can_manage_member(m.committee, m.is_founder))
    and (kind = 'development'
      or club_private.can_manage_member(committee, position in ('president', 'vice_president', 'head'))));
revoke all on public.club_member_history from public, anon, authenticated;
grant select, insert, update on public.club_member_history to authenticated;

-- A new open row ends the open one, in one statement, so a scoped admin never sees the
-- member without a Committee half way.
create function club_private.close_open_history() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.to_date is null then
    update public.club_member_history set to_date = greatest(coalesce(new.from_date, current_date), from_date)
    where member_id = new.member_id and kind = new.kind and to_date is null;
  end if;
  return new;
end;
$$;
create trigger club_member_history_close before insert on public.club_member_history
  for each row execute function club_private.close_open_history();

-- Rewrites the copy from the open row. Committee heads are on the Board (GLOSSARY.md).
-- Security invoker: the members policy still refuses a result outside the admin's scope.
create function club_private.copy_member_position(target uuid) returns void
language plpgsql set search_path = '' as $$
declare
  r public.club_member_history;
  c public.club_committees;
  board boolean;
begin
  select * into r from public.club_member_history
    where member_id = target and kind = 'role' and to_date is null;
  select * into c from public.club_committees where id = r.committee;
  board := coalesce(r.position in ('president', 'vice_president', 'head'), false);
  update public.club_members set
    committee = case when board then 'administrative' else r.committee end,
    is_founder = board,
    role = case r.position
      when 'president' then 'رئيس النادي'
      when 'vice_president' then 'نائب رئيس النادي'
      when 'head' then 'رئيس لجنة ' || c.name_ar
      when 'deputy' then 'نائب رئيس لجنة ' || c.name_ar
    end,
    role_en = case r.position
      when 'president' then 'Club president'
      when 'vice_president' then 'Club vice president'
      when 'head' then c.name_en || ' committee head'
      when 'deputy' then c.name_en || ' committee deputy'
    end
  where id = target;
end;
$$;

create function club_private.history_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.kind <> 'role' then return null; end if;
  -- Past rows, and date corrections, change nothing current (and keep a typed title).
  if tg_op = 'INSERT' and new.to_date is not null then return null; end if;
  if tg_op = 'UPDATE' and new.to_date is not null and old.to_date is not null then
    return null;
  end if;
  if tg_op = 'UPDATE' and new.committee is not distinct from old.committee
    and new.position is not distinct from old.position
    and (new.to_date is null) = (old.to_date is null) then
    return null;
  end if;
  perform club_private.copy_member_position(new.member_id);
  return null;
end;
$$;
create trigger club_member_history_copy after insert or update on public.club_member_history
  for each row when (pg_trigger_depth() = 0)
  execute function club_private.history_changed();

-- The other direction. Security definer: the members policy has already allowed this write.
create function club_private.member_columns_to_history() returns trigger
language plpgsql security definer set search_path = '' as $$
declare since date := current_date;
begin
  if tg_op = 'UPDATE' and new.committee is not distinct from old.committee
    and new.is_founder is not distinct from old.is_founder then
    return null;
  end if;
  if tg_op = 'INSERT' then since := coalesce(new.joined_on, current_date); end if;
  if new.committee = 'development' then
    insert into public.club_member_history (member_id, kind, from_date)
      select new.id, 'development', since where not exists (
        select 1 from public.club_member_history
        where member_id = new.id and kind = 'development' and to_date is null);
    return null;
  end if;
  update public.club_member_history set to_date = greatest(current_date, from_date)
    where member_id = new.id and kind = 'role' and to_date is null;
  if new.committee in ('media', 'relations', 'activities') and not new.is_founder then
    insert into public.club_member_history (member_id, kind, committee, position, from_date)
      values (new.id, 'role', new.committee, 'member', since);
  end if;
  return null;
end;
$$;
create trigger club_members_history after insert or update of committee, is_founder
  on public.club_members for each row when (pg_trigger_depth() = 0)
  execute function club_private.member_columns_to_history();

-- Head and deputy titles carry the Committee name.
create function club_private.committee_renamed() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform club_private.copy_member_position(member_id) from public.club_member_history
    where committee = new.id and to_date is null and position in ('head', 'deputy');
  return null;
end;
$$;
create trigger club_committees_renamed after update on public.club_committees
  for each row when (old.name_ar <> new.name_ar or old.name_en <> new.name_en)
  execute function club_private.committee_renamed();

revoke all on function club_private.close_open_history(), club_private.history_changed(),
  club_private.member_columns_to_history(), club_private.committee_renamed(),
  club_private.copy_member_position(uuid) from public, anon;
grant execute on function club_private.copy_member_position(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
