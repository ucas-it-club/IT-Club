-- Issue #176: an event, its people and its partners save together or not at all.
--
-- Security invoker: the event write is checked by the same row policies, column
-- grants and triggers as a direct insert or update. People and partners go through
-- the existing functions, which the live admin keeps calling until the new one ships.
begin;

-- `target_event` is null for a new event. `event_row` maps column names to values.
create function public.club_save_event(
  target_event uuid, event_row jsonb, people jsonb, partner_ids uuid[]
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  columns text;
  saved uuid;
begin
  select string_agg(format('%I', key), ',') into columns from jsonb_object_keys(event_row) key;
  if target_event is null then
    execute format(
      'insert into public.club_events(%1$s)
       select %1$s from jsonb_populate_record(null::public.club_events, $1) returning id',
      columns) into saved using event_row;
  else
    execute format(
      'update public.club_events set (%1$s) =
       (select %1$s from jsonb_populate_record(null::public.club_events, $1))
       where id = $2 returning id',
      columns) into saved using event_row, target_event;
  end if;
  -- Row security hides a refused update, so no row must not pass silently.
  if saved is null then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  perform public.club_save_event_people(saved, people);
  perform public.club_save_event_partners(saved, partner_ids);
  return saved;
end;$$;

revoke all on function public.club_save_event(uuid, jsonb, jsonb, uuid[]) from public, anon;
grant execute on function public.club_save_event(uuid, jsonb, jsonb, uuid[]) to authenticated;

notify pgrst, 'reload schema';
commit;
