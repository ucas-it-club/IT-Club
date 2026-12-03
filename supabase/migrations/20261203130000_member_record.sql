-- Issue #96: the member record. Status gains inactive and withdrawn; public
-- profile details become columns; WhatsApp, shirt size, equipment and notes go
-- in their own table that only super admins can read or write.
--
-- Every admin is the `authenticated` role, so a column grant cannot hide a
-- column from some admins: the private details need their own table and RLS.
begin;

alter table public.club_members
  drop constraint club_members_member_status,
  add constraint club_members_member_status
    check (member_status in ('active', 'inactive', 'alumni', 'withdrawn')),
  -- The full English name printed on certificates; title_en is the card name.
  add column certificate_name_en text,
  -- Male or female campus, as on events (20261203120000_event_fields.sql).
  add column campus_branch text,
  add column major text,
  add column graduation_year integer,
  add column joined_on date,
  add column behance_url text,
  add constraint club_members_certificate_name_en
    check (length(trim(certificate_name_en)) between 2 and 200),
  add constraint club_members_campus_branch check (campus_branch in ('male', 'female')),
  add constraint club_members_major check (length(trim(major)) between 2 and 200),
  add constraint club_members_graduation_year check (graduation_year between 2000 and 2100),
  add constraint club_members_behance_url
    check (behance_url ~ '^https://' and length(behance_url) <= 500);

-- Public profile details: visitors read them like the other card columns.
grant select(certificate_name_en, campus_branch, major, graduation_year, joined_on, behance_url)
  on public.club_members to anon;
grant insert(certificate_name_en, campus_branch, major, graduation_year, joined_on, behance_url),
  update(certificate_name_en, campus_branch, major, graduation_year, joined_on, behance_url)
  on public.club_members to authenticated;

create table public.club_member_private (
  member_id uuid primary key references public.club_members(id) on delete cascade,
  whatsapp text check (whatsapp ~ '^[+]?[0-9 ]{7,20}$'),
  shirt_size text check (shirt_size in ('XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL')),
  equipment text check (length(equipment) <= 1000),
  notes text check (length(notes) <= 5000),
  updated_at timestamptz not null default now()
);
alter table public.club_member_private enable row level security;
create policy club_member_private_read on public.club_member_private for select to authenticated
  using (club_private.is_super());
create policy club_member_private_insert on public.club_member_private for insert
  to authenticated with check (club_private.is_super());
create policy club_member_private_update on public.club_member_private for update
  to authenticated using (club_private.is_super()) with check (club_private.is_super());
create policy club_member_private_delete on public.club_member_private for delete
  to authenticated using (club_private.is_super());
-- Supabase grants new public tables to anon by default; visitors get nothing.
revoke all on public.club_member_private from public, anon;
grant select, insert, update, delete on public.club_member_private to authenticated;

notify pgrst, 'reload schema';
commit;
