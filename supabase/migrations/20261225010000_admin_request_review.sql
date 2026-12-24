begin;

alter table public.club_admin_requests
  add column applicant_id uuid
  references auth.users(id) on delete set null;

create unique index club_admin_requests_pending_applicant
on public.club_admin_requests(applicant_id)
where status = 'pending';

create function public.submit_admin_request(
  p_name text,
  p_phone text,
  p_committee text,
  p_position text,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  address text;
  ticket uuid;
begin
  select lower(email) into address
  from auth.users
  where id = actor
    and email_confirmed_at is not null
  for share;

  if address is null or exists (
    select 1 from public.club_admins
    where id = actor
  ) then
    raise exception 'Verified applicant required'
      using errcode = '42501';
  end if;

  insert into public.club_admin_requests (
    applicant_id,
    email,
    full_name,
    phone,
    committee,
    position_title,
    reason
  )
  values (
    actor,
    address,
    trim(p_name),
    trim(p_phone),
    p_committee,
    trim(p_position),
    trim(p_reason)
  )
  returning id into ticket;

  return ticket;
end;
$$;

create function public.review_admin_request(
  p_id uuid,
  p_decision text,
  p_role text default null,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.club_admin_requests%rowtype;
  granted_role public.club_admins.role%type;
begin
  if public.is_club_owner() is not true then
    raise exception 'Owner required'
      using errcode = '42501';
  end if;

  select * into r
  from public.club_admin_requests
  where id = p_id
    and status = 'pending'
  for update;

  if not found then
    raise exception 'Request unavailable';
  end if;

  if p_decision = 'approved' then

    if p_role is null or p_role not in (
      'editor',
      'events_editor',
      'media_editor',
      'communications_editor'
    ) then
      raise exception 'Invalid role';
    end if;

    perform 1 from auth.users
    where id = r.applicant_id
      and lower(email) = r.email
      and email_confirmed_at is not null
    for share;

    if not found then
      raise exception 'Applicant identity changed';
    end if;

    granted_role := p_role;

    insert into public.club_admins (
      id,
      name,
      email,
      role
    )
    values (
      r.applicant_id,
      r.full_name,
      r.email,
      granted_role
    );

  elsif p_decision = 'rejected' then

    if p_role is not null then
      raise exception 'Unexpected role';
    end if;

  else
    raise exception 'Invalid decision';
  end if;

  update public.club_admin_requests
  set
    status = p_decision,
    reviewed_at = now(),
    reviewed_by = auth.uid(),
    assigned_role = p_role,
    rejection_reason = case
      when p_decision = 'rejected'
      then nullif(trim(p_note), '')
    end
  where id = p_id;
end;
$$;

revoke all on function
public.submit_admin_request(text,text,text,text,text),
public.review_admin_request(uuid,text,text,text)
from public, anon;

grant execute on function
public.submit_admin_request(text,text,text,text,text),
public.review_admin_request(uuid,text,text,text)
to authenticated;

notify pgrst, 'reload schema';

commit;
