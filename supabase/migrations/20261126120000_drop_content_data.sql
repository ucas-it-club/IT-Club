-- Issue #50, contract step: content lives only in typed columns.
-- The app reads and saves columns since #91 and #108. This drops every `data`
-- copy except club_submissions (each form has its own shape), the legacy
-- club_content view, and the triggers that kept `data` and the columns in step.
-- No cascade anywhere: a missed dependency must fail the push, not vanish.

-- 1. Refuse to run if any `data` copy has drifted from its columns, so no value
--    the columns lack is lost. The builders rebuild `data` from the columns.
do $$
declare drifted text;
begin
  select string_agg(t, ', ') into drifted from (
    select 'club_members' t where exists(
      select 1 from public.club_members r where r.data is distinct from club_private.member_data(r))
    union all select 'club_events' where exists(
      select 1 from public.club_events r where r.data is distinct from club_private.event_data(r))
    union all select 'club_news' where exists(
      select 1 from public.club_news r where r.data is distinct from club_private.news_data(r))
    union all select 'club_partners' where exists(
      select 1 from public.club_partners r where r.data is distinct from club_private.partner_data(r))
    union all select 'club_achievements' where exists(
      select 1 from public.club_achievements r
      where r.data is distinct from club_private.achievement_data(r))
    union all select 'club_settings' where exists(
      select 1 from public.club_settings r where r.data is distinct from club_private.settings_data(r))
  ) found;
  if drifted is not null then
    raise exception 'data differs from the typed columns in: %', drifted;
  end if;
end $$;

-- 2. The legacy club_content view and its write paths.
drop view public.club_content;
drop function club_private.compat_partner_content();
drop function club_private.guard_legacy_event_writes();

-- 3. The data <-> column sync triggers and the builders behind them.
drop trigger aa_club_members_columns on public.club_members;
drop trigger aa_club_events_columns on public.club_events;
drop trigger aa_club_news_columns on public.club_news;
drop trigger aa_club_partners_columns on public.club_partners;
drop trigger aa_club_achievements_columns on public.club_achievements;
drop trigger aa_club_settings_columns on public.club_settings;
drop trigger club_events_presenter on public.club_events;
drop trigger club_event_people_refresh on public.club_event_people;
drop function club_private.sync_member_columns();
drop function club_private.sync_event_columns();
drop function club_private.sync_news_columns();
drop function club_private.sync_partner_columns();
drop function club_private.sync_achievement_columns();
drop function club_private.sync_settings_columns();
drop function club_private.sync_event_presenter();
drop function club_private.refresh_event_data();
drop function club_private.member_data(public.club_members);
drop function club_private.event_data(public.club_events);
drop function club_private.news_data(public.club_news);
drop function club_private.partner_data(public.club_partners);
drop function club_private.achievement_data(public.club_achievements);
drop function club_private.settings_data(public.club_settings);

-- 4. Media triggers fire on `images` only (they listed `data` too).
drop trigger club_members_sync_media on public.club_members;
create trigger club_members_sync_media after insert or update of images
  on public.club_members for each row execute function club_private.sync_media();
drop trigger club_events_sync_media on public.club_events;
create trigger club_events_sync_media after insert or update of images
  on public.club_events for each row execute function club_private.sync_media();
drop trigger club_news_sync_media on public.club_news;
create trigger club_news_sync_media after insert or update of images
  on public.club_news for each row execute function club_private.sync_media();
drop trigger club_partners_sync_media on public.club_partners;
create trigger club_partners_sync_media after insert or update of images
  on public.club_partners for each row execute function club_private.sync_media();

drop trigger club_members_validate_assets on public.club_members;
create trigger club_members_validate_assets before insert or update of images
  on public.club_members for each row execute function club_private.validate_member_assets();
drop trigger club_events_validate_assets on public.club_events;
create trigger club_events_validate_assets before insert or update of images
  on public.club_events for each row execute function club_private.validate_event_assets();
drop trigger club_news_validate_assets on public.club_news;
create trigger club_news_validate_assets before insert or update of images
  on public.club_news for each row execute function club_private.validate_news_assets();
drop trigger club_partners_validate_assets on public.club_partners;
create trigger club_partners_validate_assets before insert or update of images
  on public.club_partners for each row execute function club_private.validate_partner_assets();

-- 5. Functions that still fell back to `data`, now columns only.
create or replace function club_private.fill_slug()
returns trigger language plpgsql security definer set search_path = '' as $$
declare base text; candidate text; n int := 1;
begin
  if new.slug is not null then return new; end if;
  base := club_private.slugify(new.title_en);
  if base is null then return new; end if;
  candidate := base;
  while exists(
    select 1 from club_private.content_slugs registered
    where registered.slug = candidate and registered.content_id <> new.id
  ) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  new.slug := candidate;
  return new;
end;
$$;

create or replace function club_private.sync_media()
returns trigger language plpgsql security definer set search_path = '' as $$
declare url text; asset uuid;
begin
  if TG_TABLE_NAME = 'club_members' then
    delete from public.club_member_media where member_id = new.id;
  elsif TG_TABLE_NAME = 'club_events' then
    delete from public.club_event_media where event_id = new.id;
  elsif TG_TABLE_NAME = 'club_news' then
    delete from public.club_news_media where news_id = new.id;
  elsif TG_TABLE_NAME = 'club_partners' then
    delete from public.club_partner_media where partner_id = new.id;
  else
    raise exception 'Unsupported content table';
  end if;

  foreach url in array new.images loop
    select id into asset from public.club_media
    where club_private.media_url(path) = url and not deleting for share;
    if not found then
      raise exception 'Image is missing or being deleted. Refresh the media library.';
    end if;
    if TG_TABLE_NAME = 'club_members' then
      insert into public.club_member_media(member_id, media_id) values(new.id, asset)
      on conflict do nothing;
    elsif TG_TABLE_NAME = 'club_events' then
      insert into public.club_event_media(event_id, media_id) values(new.id, asset)
      on conflict do nothing;
    elsif TG_TABLE_NAME = 'club_news' then
      insert into public.club_news_media(news_id, media_id) values(new.id, asset)
      on conflict do nothing;
    else
      insert into public.club_partner_media(partner_id, media_id) values(new.id, asset)
      on conflict do nothing;
    end if;
  end loop;
  return new;
end;
$$;

-- new_data is now the row as columns (the same object the app saves), not the
-- old `data` shape. Missing keys take the column default; id, slug and
-- created_at always come from the moved article.
create or replace function club_private.move_article(
  source_kind text, target_kind text, article_id uuid, new_data jsonb, new_slug text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare original_created_at timestamptz; fixed jsonb;
begin
  if not club_private.is_editor() then raise exception 'Not authorized'; end if;
  if source_kind not in ('events', 'news') or target_kind not in ('events', 'news')
    or source_kind = target_kind then raise exception 'Invalid content type change'; end if;
  if jsonb_typeof(new_data) is distinct from 'object' then
    raise exception 'Article must be an object' using errcode = '22023';
  end if;

  if source_kind = 'events' then
    select created_at into original_created_at from public.club_events where id = article_id for update;
    if not found then raise exception 'Article not found'; end if;
    delete from public.club_events where id = article_id;
  else
    select created_at into original_created_at from public.club_news where id = article_id for update;
    if not found then raise exception 'Article not found'; end if;
    delete from public.club_news where id = article_id;
  end if;

  fixed := jsonb_build_object('id', article_id, 'slug', new_slug,
    'created_at', original_created_at, 'updated_at', now(), 'updated_by', null);
  if target_kind = 'events' then
    insert into public.club_events
    select (jsonb_populate_record(null::public.club_events,
      jsonb_build_object('images', '[]'::jsonb) || new_data || fixed)).*;
  else
    insert into public.club_news
    select (jsonb_populate_record(null::public.club_news,
      jsonb_build_object('images', '[]'::jsonb, 'publication_status', 'published',
        'featured', false) || new_data || fixed)).*;
  end if;
  return article_id;
end;
$$;

create or replace function club_private.set_team_visibility(is_visible boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not club_private.is_editor() then
    raise exception 'Not authorized';
  end if;
  if is_visible is null then
    raise exception 'Visibility is required';
  end if;

  insert into public.club_settings(id, team_visible) values('public', is_visible)
  on conflict (id) do update set team_visible = excluded.team_visible;

  return is_visible;
end;
$$;

-- 6. The copies themselves.
alter table public.club_members drop column data;
alter table public.club_events drop column data;
alter table public.club_news drop column data;
alter table public.club_partners drop column data;
alter table public.club_achievements drop column data;
alter table public.club_settings drop column data;
