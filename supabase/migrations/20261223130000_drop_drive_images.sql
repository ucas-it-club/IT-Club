-- Issue #95: images live in Supabase storage only. Drop the Drive link columns.
-- Stops, changing nothing, while any article still holds a Drive link.
begin;

lock table public.club_news, public.club_events in access exclusive mode;

do $$
declare held text;
begin
  select string_agg(source || ' ' || id, ', ') into held from (
    select 'club_news' as source, id from public.club_news where cardinality(drive_image_urls) > 0
    union all
    select 'club_events', id from public.club_events where cardinality(drive_image_urls) > 0
  ) rows_with_links;
  if held is not null then
    raise exception 'Drive links are still stored in: %. Remove them before this migration.', held;
  end if;
end;$$;

-- The check constraints go with their columns, which frees the function.
alter table public.club_news drop column drive_image_urls;
alter table public.club_events drop column drive_image_urls;
drop function club_private.valid_drive_urls(text[]);
-- Unused since 20261126120000 dropped the content `data` columns; it named Drive links.
drop function club_private.valid_content(text, jsonb);

notify pgrst, 'reload schema';
commit;
