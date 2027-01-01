create table club_private.translation_usage (
  usage_day date primary key,
  requests bigint not null check (requests >= 0),
  characters bigint not null check (characters >= 0)
);

alter table club_private.translation_usage enable row level security;
revoke all on club_private.translation_usage from public, anon, authenticated;

create function public.club_translation_usage(source_characters integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
  month_start date := date_trunc('month', today::timestamp)::date;
begin
  if source_characters is null or source_characters not between 0 and 24000 then
    raise exception 'invalid character count';
  end if;
  if source_characters > 0 then
    insert into club_private.translation_usage as totals (usage_day, requests, characters)
      values (today, 1, source_characters)
      on conflict (usage_day) do update
      set requests = totals.requests + 1,
          characters = totals.characters + excluded.characters;
  end if;
  return (
    select jsonb_build_object(
      'day', jsonb_build_object(
        'requests', coalesce(sum(requests) filter (where usage_day = today), 0),
        'characters', coalesce(sum(characters) filter (where usage_day = today), 0)),
      'month', jsonb_build_object(
        'requests', coalesce(sum(requests), 0),
        'characters', coalesce(sum(characters), 0))
    )
    from club_private.translation_usage where usage_day between month_start and today
  );
end;
$$;

revoke all on function public.club_translation_usage(integer) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.club_translation_usage(integer) to service_role;
  end if;
end;
$$;
