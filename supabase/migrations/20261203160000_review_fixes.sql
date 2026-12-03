-- Review fixes for #96, #57 and #100. Fixes forward; the migrations they correct are
-- 20261203130000_form_storage, 20261203134500_member_record and 20261203140000_event_contributions.
begin;

-- #96: the member record is for admins, not visitors. Admins read it with their session.
revoke select(certificate_name_en, campus_branch, major, graduation_year, joined_on, behance_url)
  on public.club_members from anon;

-- #57: every attempt counts, and the count comes before validation and the form lock.
-- A raised error rolls back its own transaction, so the attempt is recorded by its own RPC,
-- which the submit-form Edge Function calls before club_submit_form.
-- shortcut: 5 per form per IP an hour; one campus Wi-Fi IP will hit it once event signup
-- moves here (#60), raise this number then.
create function public.club_form_attempt(form_slug text, ip text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  ip_key bytea;
begin
  -- Unknown slugs have no form to count against; club_submit_form refuses them.
  select id into target from public.club_forms where slug = form_slug;
  if target is null then return; end if;
  ip_key := sha256(convert_to((select salt from club_private.feedback_salt limit 1) || coalesce(ip, ''), 'UTF8'));
  -- Serialises one IP's attempts on one form so the count cannot race.
  perform pg_advisory_xact_lock(hashtext(target::text || encode(ip_key, 'hex')));
  delete from club_private.form_rate where created_at < now() - interval '1 hour';
  insert into club_private.form_rate(form_id, ip_hash) values (target, ip_key);
  if (select count(*) from club_private.form_rate where form_id = target and ip_hash = ip_key) > 5 then
    raise exception 'form_rate_limited';
  end if;
end;
$$;
-- The ip argument is trusted, so only the Edge Function (service role) may call this.
revoke all on function public.club_form_attempt(text, text) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.club_form_attempt(text, text) to service_role;
  end if;
end;
$$;

-- #57: a unique answer no longer makes a question required; uniqueness applies when answered.
create or replace function public.club_form(form_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
 select jsonb_strip_nulls(jsonb_build_object(
   'slug', f.slug, 'title', f.title, 'title_en', f.title_en,
   'description', f.description, 'description_en', f.description_en,
   'closed_message', f.closed_message, 'closed_message_en', f.closed_message_en,
   'state', s.state,
   'questions', case when s.state = 'open' then (
     select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
       'id', q.id, 'kind', q.kind, 'label', q.label, 'label_en', q.label_en,
       'help', q.help, 'help_en', q.help_en, 'required', q.required,
       'options', q.options, 'min', q.min, 'max', q.max)) order by q.position)
     from public.club_form_questions q where q.form_id = f.id) end))
 from public.club_forms f, lateral (select club_private.form_state(f) state) s
 where f.slug = form_slug;
$$;

create or replace function club_private.form_answers_error(target_form uuid, answers jsonb) returns text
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
      if q.required then return q.id::text; end if;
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

-- Same checks as before, without the rate limit (club_form_attempt) and with blank unique
-- answers never counted as duplicates.
create or replace function public.club_submit_form(form_slug text, answers jsonb, website text, ip text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.club_forms;
  bad text;
  q public.club_form_questions;
  state text;
  answer text;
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
    answer := lower(trim(club_submit_form.answers->>q.id::text));
    if coalesce(answer, '') <> '' and exists (select 1 from public.club_form_responses r
        where r.form_id = f.id and lower(trim(r.answers->>q.id::text)) = answer) then
      raise exception 'form_duplicate' using detail = q.id::text;
    end if;
  end loop;

  insert into public.club_form_responses(form_id, answers) values (f.id, club_submit_form.answers);
  return f.thank_you_message;
end;
$$;

-- #100: visitors see an Event's people only while they can see the Event. club_events has
-- no published flag yet (read is open to all), so today this matches "the event exists";
-- the subquery runs under club_events' RLS, so it follows any future hiding.
drop policy club_event_people_read_public on public.club_event_people;
create policy club_event_people_read_public on public.club_event_people for select to anon
  using (show_on_event_page
    and exists (select 1 from public.club_events e where e.id = event_id));

notify pgrst, 'reload schema';
commit;
