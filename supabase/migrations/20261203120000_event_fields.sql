-- Issue #101: the event facts the club reports on.
--
-- Attendee count is typed in by admins (old events have no registration data),
-- campus branch is male, female or both, and partners are picked from
-- club_partners. Event managers edit all three, like the rest of the event.
begin;

alter table public.club_events
  add column attendee_count integer check (attendee_count >= 0),
  add column campus_branch text check (campus_branch in ('male', 'female', 'both'));

grant insert(attendee_count, campus_branch), update(attendee_count, campus_branch)
  on public.club_events to authenticated;

create table public.club_event_partners (
  event_id uuid not null references public.club_events(id) on delete cascade,
  partner_id uuid not null references public.club_partners(id) on delete cascade,
  primary key (event_id, partner_id)
);
create index club_event_partners_partner on public.club_event_partners(partner_id);

alter table public.club_event_partners enable row level security;
create policy club_event_partners_read on public.club_event_partners for select
  to anon, authenticated using (true);
create policy club_event_partners_insert on public.club_event_partners for insert
  to authenticated with check (club_private.can_manage_events());
create policy club_event_partners_delete on public.club_event_partners for delete
  to authenticated using (club_private.can_manage_events());

revoke all on public.club_event_partners from anon, authenticated;
grant select on public.club_event_partners to anon, authenticated;
grant insert, delete on public.club_event_partners to authenticated;

-- Replaces an event's partners in one transaction.
create function public.club_save_event_partners(target_event uuid, partner_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not club_private.can_manage_events() then
    raise exception 'Event access required' using errcode = '42501';
  end if;
  delete from public.club_event_partners where event_id = target_event;
  insert into public.club_event_partners(event_id, partner_id)
  select distinct target_event, p from unnest(coalesce(partner_ids, '{}')) p;
end;$$;

revoke all on function public.club_save_event_partners(uuid, uuid[]) from public, anon;
grant execute on function public.club_save_event_partners(uuid, uuid[]) to authenticated;

notify pgrst, 'reload schema';
commit;
