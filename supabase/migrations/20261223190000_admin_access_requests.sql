-- Phase 1: owner identity and request storage.
begin;

create table club_private.admin_owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique
    references auth.users(id) on delete restrict
);

revoke all on club_private.admin_owner
from public, anon, authenticated;

create function club_private.bootstrap_admin_owner()
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  candidate uuid;
begin
  begin
    select u.id into strict candidate
    from auth.users u
    join public.club_admins a on a.id = u.id
    where lower(u.email) = 'itclub@ucas.edu.ps'
      and u.email_confirmed_at is not null
      and a.role = 'super_admin';
  exception when no_data_found then
    return false;
  end;

  insert into club_private.admin_owner (user_id)
  values (candidate)
  on conflict (singleton) do nothing;

  if not exists (
    select 1
    from club_private.admin_owner o
    where o.user_id = candidate
  ) then
    raise exception 'Club owner is already bound to another identity';
  end if;

  return true;
end;
$$;

revoke all on function club_private.bootstrap_admin_owner()
from public, anon, authenticated;

do $$
begin
  if not club_private.bootstrap_admin_owner() then
    raise notice 'Club owner not yet configured';
  end if;
end;
$$;

create function public.is_club_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from club_private.admin_owner o
    join public.club_admins a on a.id = o.user_id
    where o.user_id = (select auth.uid())
      and a.role = 'super_admin'
  );
$$;

revoke all on function public.is_club_owner()
from public, anon;

grant execute on function public.is_club_owner()
to authenticated;

create table public.club_admin_requests (
  id uuid primary key default gen_random_uuid(),

  full_name text not null
    check (
      length(trim(full_name)) between 2 and 150
      and full_name ~ '[^\s\xa0]'
    ),

  email text not null
    check (
      length(email) <= 254
      and email = lower(trim(email))
      and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    ),

  phone text not null
    check (
      length(trim(phone)) between 7 and 25
      and phone ~ '[0-9]'
    ),

  committee text not null
    check (
      committee in (
        'events',
        'media',
        'communications',
        'general'
      )
    ),

  position_title text not null
    check (
      length(trim(position_title)) between 2 and 100
      and position_title ~ '[^\s\xa0]'
    ),

  reason text not null
    check (
      length(trim(reason)) between 10 and 1000
      and reason ~ '[^\s\xa0]'
    ),

  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),

  assigned_role text
    check (
      assigned_role in (
        'editor',
        'events_editor',
        'media_editor',
        'communications_editor'
      )
    ),

  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),

  rejection_reason text
    check (length(rejection_reason) <= 500),

  constraint admin_request_review_state check (
    (
      status = 'pending'
      and reviewed_at is null
      and reviewed_by is null
      and assigned_role is null
      and rejection_reason is null
    )
    or
    (
      status = 'approved'
      and reviewed_at is not null
      and reviewed_by is not null
      and assigned_role is not null
      and rejection_reason is null
    )
    or
    (
      status = 'rejected'
      and reviewed_at is not null
      and reviewed_by is not null
      and assigned_role is null
    )
  )
);

create unique index club_admin_requests_pending_email
on public.club_admin_requests (email)
where status = 'pending';

create index club_admin_requests_status_created
on public.club_admin_requests (status, created_at desc);

alter table public.club_admin_requests
enable row level security;

revoke all on public.club_admin_requests
from public, anon, authenticated;

grant select on public.club_admin_requests
to authenticated;

create policy admin_requests_owner_read
on public.club_admin_requests
for select to authenticated
using ((select public.is_club_owner()));

-- Submission and review require the later backend phase.
notify pgrst, 'reload schema';

commit;
