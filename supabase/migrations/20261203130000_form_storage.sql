-- Issue #57: forms, their questions and their responses live in the database.
-- Visitors get no table rights. They read a form through club_form(slug) and submit through
-- the submit-form Edge Function, which calls club_submit_form with the service key and the
-- visitor's IP. club_submit_form is the one place answers are checked against questions.
-- Admins read by role: editors and super admins every form, the events committee event
-- forms, the communications committee the join form and the forms they created.
begin;

create table public.club_forms (
 id uuid primary key default gen_random_uuid(),
 slug text not null unique check (length(slug) <= 80 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 kind text not null check (kind in ('join','event','other')),
 title text not null check (length(trim(title)) between 2 and 200),
 title_en text check (length(trim(title_en)) between 2 and 200),
 description text check (length(description) <= 5000),
 description_en text check (length(description_en) <= 5000),
 opens_at timestamptz,
 closes_at timestamptz,
 max_responses int check (max_responses >= 0),
 thank_you_message text check (length(thank_you_message) <= 2000),
 thank_you_message_en text check (length(thank_you_message_en) <= 2000),
 closed_message text check (length(closed_message) <= 2000),
 closed_message_en text check (length(closed_message_en) <= 2000),
 created_by uuid default auth.uid() references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 check (opens_at is null or closes_at is null or opens_at < closes_at)
);

create table public.club_form_questions (
 id uuid primary key default gen_random_uuid(),
 form_id uuid not null references public.club_forms(id) on delete cascade,
 position int not null check (position >= 0),
 kind text not null check (kind in ('short_text','long_text','multiple_choice','checkboxes',
   'dropdown','phone','email','student_id','number','date','scale')),
 label text not null check (length(trim(label)) between 1 and 500),
 label_en text check (length(trim(label_en)) between 1 and 500),
 help text check (length(help) <= 1000),
 help_en text check (length(help_en) <= 1000),
 required boolean not null default false,
 options text[],
 min numeric,
 max numeric,
 -- "One response per phone or email": a second response with this answer is refused.
 unique_answer boolean not null default false,
 unique (form_id, position),
 check ((kind in ('multiple_choice','checkboxes','dropdown')) = (options is not null)),
 check (options is null or (cardinality(options) between 1 and 50 and array_position(options, '') is null)),
 check (kind in ('number','scale') or (min is null and max is null)),
 check (min is null or max is null or min < max),
 check (kind <> 'scale' or (min is not null and max is not null and min = trunc(min)
   and max = trunc(max) and min >= 0 and max <= 10)),
 check (not unique_answer or kind in ('phone','email'))
);

create table public.club_form_responses (
 id uuid primary key default gen_random_uuid(),
 form_id uuid not null references public.club_forms(id) on delete cascade,
 answers jsonb not null check (jsonb_typeof(answers) = 'object'),
 created_at timestamptz not null default now()
);
create index club_form_responses_form on public.club_form_responses(form_id, created_at desc);

create function club_private.can_read_form(form_kind text, form_creator uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.club_admins a where a.id = (select auth.uid()) and (
   a.role in ('editor','super_admin')
   or (a.role = 'events_editor' and form_kind = 'event')
   or (a.role = 'communications_editor' and (form_kind = 'join' or form_creator = a.id))));
$$;

alter table public.club_forms enable row level security;
alter table public.club_form_questions enable row level security;
alter table public.club_form_responses enable row level security;
revoke all on public.club_forms, public.club_form_questions, public.club_form_responses
 from public, anon, authenticated;
grant select, insert, update, delete on public.club_forms, public.club_form_questions to authenticated;
grant select, delete on public.club_form_responses to authenticated;

create policy club_forms_read on public.club_forms for select to authenticated
 using (club_private.can_read_form(kind, created_by));
create policy club_forms_add on public.club_forms for insert to authenticated
 with check (club_private.can_read_form(kind, created_by));
create policy club_forms_change on public.club_forms for update to authenticated
 using (club_private.can_read_form(kind, created_by))
 with check (club_private.can_read_form(kind, created_by));
create policy club_forms_delete on public.club_forms for delete to authenticated
 using (club_private.can_read_form(kind, created_by));
-- Questions and responses follow their form; the subquery runs under club_forms' RLS.
create policy club_form_questions_all on public.club_form_questions for all to authenticated
 using (exists (select 1 from public.club_forms f where f.id = form_id))
 with check (exists (select 1 from public.club_forms f where f.id = form_id));
create policy club_form_responses_read on public.club_form_responses for select to authenticated
 using (exists (select 1 from public.club_forms f where f.id = form_id));
create policy club_form_responses_delete on public.club_form_responses for delete to authenticated
 using (exists (select 1 from public.club_forms f where f.id = form_id));

-- Same salted-hash idea as Site Feedback (reusing its salt), but a budget per form.
create table club_private.form_rate (
 form_id uuid not null,
 ip_hash bytea not null,
 created_at timestamptz not null default now()
);
create index form_rate_recent on club_private.form_rate(form_id, ip_hash, created_at);
revoke all on club_private.form_rate from public, anon, authenticated;

create function club_private.form_state(f public.club_forms) returns text
language sql stable set search_path = '' as $$
 select case
   when (f.opens_at is not null and now() < f.opens_at)
     or (f.closes_at is not null and now() >= f.closes_at) then 'closed'
   when f.max_responses is not null and f.max_responses <=
     (select count(*) from public.club_form_responses r where r.form_id = f.id) then 'full'
   else 'open' end;
$$;

/** What a visitor needs to render one form; questions only while it is open. */
create function public.club_form(form_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
 select jsonb_strip_nulls(jsonb_build_object(
   'slug', f.slug, 'title', f.title, 'title_en', f.title_en,
   'description', f.description, 'description_en', f.description_en,
   'closed_message', f.closed_message, 'closed_message_en', f.closed_message_en,
   'state', s.state,
   'questions', case when s.state = 'open' then (
     select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
       'id', q.id, 'kind', q.kind, 'label', q.label, 'label_en', q.label_en,
       'help', q.help, 'help_en', q.help_en, 'required', q.required or q.unique_answer,
       'options', q.options, 'min', q.min, 'max', q.max)) order by q.position)
     from public.club_form_questions q where q.form_id = f.id) end))
 from public.club_forms f, lateral (select club_private.form_state(f) state) s
 where f.slug = form_slug;
$$;
revoke all on function public.club_form(text) from public;
grant execute on function public.club_form(text) to anon, authenticated;

create function club_private.is_date(value text) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  return value::date is not null;
exception when others then
  return false;
end;
$$;

/** The question id of the first answer that breaks its question's rules, or null when all pass. */
create function club_private.form_answers_error(target_form uuid, answers jsonb) returns text
language plpgsql stable set search_path = '' as $$
declare
  q public.club_form_questions;
  a jsonb;
  t text;
  extra text;
  ok boolean;
begin
  if jsonb_typeof(answers) is distinct from 'object' or length(answers::text) > 50000 then
    return 'answers';
  end if;
  select k into extra from jsonb_object_keys(answers) k
   where not exists (select 1 from public.club_form_questions x
     where x.form_id = target_form and x.id::text = k) limit 1;
  if extra is not null then return extra; end if;

  for q in select * from public.club_form_questions where form_id = target_form order by position loop
    a := answers->q.id::text;
    t := jsonb_typeof(a);
    -- Unanswered: missing, null, blank text or no boxes ticked.
    if a is null or t = 'null' or (t = 'string' and trim(a #>> '{}') = '')
       or (t = 'array' and jsonb_array_length(a) = 0) then
      if q.required or q.unique_answer then return q.id::text; end if;
      continue;
    end if;
    -- An assignment, not IF: plpgsql would end an IF condition at the first THEN.
    ok := case q.kind
      when 'short_text' then t = 'string' and length(trim(a #>> '{}')) <= 300
      when 'long_text' then t = 'string' and length(a #>> '{}') <= 5000
      when 'multiple_choice' then t = 'string' and (a #>> '{}') = any(q.options)
      when 'dropdown' then t = 'string' and (a #>> '{}') = any(q.options)
      when 'checkboxes' then t = 'array'
        and (select bool_and(jsonb_typeof(e) = 'string' and (e #>> '{}') = any(q.options))
               and count(distinct e) = count(*) from jsonb_array_elements(a) e)
      when 'phone' then t = 'string' and (a #>> '{}') ~ '^\+[0-9]{8,16}$'
      when 'email' then t = 'string' and length(trim(a #>> '{}')) <= 254
        and trim(a #>> '{}') ~ '^[^@ ]+@[^@ ]+[.][^@ ]+$'
      when 'student_id' then t = 'string' and (a #>> '{}') ~ '^[12][0-9]{8}$'
      when 'number' then t = 'number' and (q.min is null or a::numeric >= q.min)
        and (q.max is null or a::numeric <= q.max)
      when 'scale' then t = 'number' and a::numeric = trunc(a::numeric)
        and a::numeric between q.min and q.max
      when 'date' then t = 'string' and (a #>> '{}') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        and club_private.is_date(a #>> '{}')
    end;
    if not coalesce(ok, false) then return q.id::text; end if;
  end loop;
  return null;
end;
$$;

-- shortcut: 5 per form per IP an hour; one campus Wi-Fi IP will hit it once event signup
-- moves here (#60), raise this number then.
create function public.club_submit_form(form_slug text, answers jsonb, website text, ip text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.club_forms;
  bad text;
  q public.club_form_questions;
  ip_key bytea;
  state text;
begin
  -- The honeypot is a field people never see; only bots fill it.
  if coalesce(website, '') <> '' then raise exception 'form_rejected'; end if;

  -- Locking the form serialises its submissions, so the full and duplicate checks cannot race.
  select * into f from public.club_forms where slug = form_slug for update;
  if not found then raise exception 'form_not_found'; end if;
  state := club_private.form_state(f);
  if state = 'closed' then raise exception 'form_closed'; end if;
  if state = 'full' then raise exception 'form_full'; end if;

  bad := club_private.form_answers_error(f.id, club_submit_form.answers);
  if bad is not null then raise exception 'form_invalid' using detail = bad; end if;

  for q in select * from public.club_form_questions where form_id = f.id and unique_answer loop
    if exists (select 1 from public.club_form_responses r where r.form_id = f.id
        and lower(trim(r.answers->>q.id::text)) = lower(trim(club_submit_form.answers->>q.id::text))) then
      raise exception 'form_duplicate' using detail = q.id::text;
    end if;
  end loop;

  ip_key := sha256(convert_to((select salt from club_private.feedback_salt limit 1) || coalesce(ip, ''), 'UTF8'));
  delete from club_private.form_rate where created_at < now() - interval '1 hour';
  if (select count(*) from club_private.form_rate where form_id = f.id and ip_hash = ip_key) >= 5 then
    raise exception 'form_rate_limited';
  end if;

  insert into public.club_form_responses(form_id, answers) values (f.id, club_submit_form.answers);
  insert into club_private.form_rate(form_id, ip_hash) values (f.id, ip_key);
  return f.thank_you_message;
end;
$$;
-- The ip argument is trusted, so only the Edge Function (service role) may call this.
revoke all on function public.club_submit_form(text, jsonb, text, text) from public, anon, authenticated;
do $$
begin
  -- service_role always exists on Supabase; the PGlite tests create it only where needed.
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.club_submit_form(text, jsonb, text, text) to service_role;
  end if;
end;
$$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'club-forms-forget-ip',
      '0 * * * *',
      $job$delete from club_private.form_rate where created_at < now() - interval '1 hour'$job$
    );
  end if;
end;
$$;

commit;
