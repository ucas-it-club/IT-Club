-- Issue #45: learning resources and roadmaps (docs/research-learning-resources.md, 3.1).
-- A roadmap is a resource of type 'roadmap'. Anyone reads published rows; editors write.
-- One language of each pair is enough (#76).
begin;

create table public.club_resources (
  id uuid primary key default gen_random_uuid(),
  title text check (length(trim(title)) between 2 and 200),
  title_en text check (length(trim(title_en)) between 2 and 200),
  description text check (length(description) <= 300),
  description_en text check (length(description_en) <= 300),
  url text not null check (url ~ '^https://[^[:space:]]+$' and length(url) <= 2000),
  track text not null check (track in ('mobile','web','games','multimedia','cs-ai','security')),
  type text not null check (type in ('course','roadmap','docs','video','book')),
  level text not null check (level in ('beginner','intermediate','advanced')),
  content_language text not null check (content_language in ('ar','en')),
  cost text not null default 'free' check (cost in ('free','free_tier')),
  featured boolean not null default false,
  display_order integer check (display_order between 1 and 9999),
  status text not null default 'draft' check (status in ('draft','published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  constraint club_resources_title_one check (coalesce(title, '') || coalesce(title_en, '') ~ '[^\s\xa0]')
);
create index club_resources_updated_by on public.club_resources(updated_by);

create trigger club_resources_audit before insert or update on public.club_resources
for each row execute function club_private.audit_content();
create trigger preserve_resource_created_at before insert or update on public.club_resources
for each row execute function club_private.preserve_split_created_at();

alter table public.club_resources enable row level security;
revoke all on public.club_resources from anon, authenticated;
grant select on public.club_resources to anon, authenticated;
grant insert, update, delete on public.club_resources to authenticated;
create policy club_resources_read on public.club_resources for select to anon, authenticated
  using (status = 'published');
create policy club_resources_editors on public.club_resources for all to authenticated
  using (club_private.is_editor()) with check (club_private.is_editor());

notify pgrst, 'reload schema';
commit;
