-- Issue #60, stage 1: the committee join form and event registration become database forms.
-- The registration_* columns on club_events stay: the site that is live during the release
-- still reads them.
begin;

-- One response per student ID, as well as per phone or email.
do $$
declare
  old_check text;
begin
  select conname into strict old_check from pg_constraint
   where conrelid = 'public.club_form_questions'::regclass and contype = 'c'
     and pg_get_constraintdef(oid) like '%unique_answer%';
  execute format('alter table public.club_form_questions drop constraint %I', old_check);
end;
$$;
alter table public.club_form_questions add constraint club_form_questions_unique_kind
 check (not unique_answer or kind in ('phone','email','student_id'));

-- A campus Wi-Fi shares one IP, so the hourly budget per form and IP goes from 5 to 300. The
-- join form gets 30: with 300, one script could fill its limit of 40.
create or replace function public.club_form_attempt(form_slug text, ip text) returns void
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
  if (select count(*) from club_private.form_rate where form_id = target and ip_hash = ip_key)
    > (case when target = '60000000-0000-4000-8000-000000000000' then 30 else 300 end) then
    raise exception 'form_rate_limited';
  end if;
end;
$$;

-- The join form. Its question ids are fixed: src/lib/club/join-form.ts maps the wizard onto them.
-- Questions only one committee is asked are optional here; the wizard requires them.
do $$
declare
  join_form constant uuid := '60000000-0000-4000-8000-000000000000';
begin
  insert into public.club_forms(id, slug, kind, title, title_en, max_responses)
   values (join_form, 'committee-application', 'join', 'الانضمام إلى النادي', 'Join the club', 40);
  insert into public.club_form_questions(id, form_id, position, kind, label, label_en, required, options, unique_answer) values
 ('60000000-0000-4000-8000-000000000001', join_form, 0, 'multiple_choice', 'اللجنة', 'Committee', true, array['الأنشطة','العلاقات العامة','الإعلام'], false),
 ('60000000-0000-4000-8000-000000000002', join_form, 1, 'short_text', 'الاسم الكامل', 'Full name', true, null, false),
 ('60000000-0000-4000-8000-000000000003', join_form, 2, 'student_id', 'الرقم الجامعي', 'Student ID', true, null, true),
 ('60000000-0000-4000-8000-000000000004', join_form, 3, 'phone', 'رقم الواتساب', 'WhatsApp number', true, null, false),
 ('60000000-0000-4000-8000-000000000005', join_form, 4, 'email', 'البريد الجامعي', 'University email', true, null, false),
 ('60000000-0000-4000-8000-000000000006', join_form, 5, 'multiple_choice', 'التخصص', 'Major', true, array['تصميم و برمجة تطبيقات الموبايل','تصميم و برمجة الألعاب الموبايل','تصميم و برمجة صفحات الويب','تكنولوجيا الوسائط المتعددة'], false),
 ('60000000-0000-4000-8000-000000000007', join_form, 6, 'multiple_choice', 'السنة الدراسية', 'Study year', true, array['1','2','3','4'], false),
 ('60000000-0000-4000-8000-000000000008', join_form, 7, 'checkboxes', 'المهارات', 'Skills', false, array['التصميم','مونتاج الفيديو','البرمجة','التصوير','التقديم'], false),
 ('60000000-0000-4000-8000-000000000009', join_form, 8, 'long_text', 'تفاصيل المهارات', 'Skill details', true, null, false),
 ('60000000-0000-4000-8000-000000000010', join_form, 9, 'long_text', 'سبب الانضمام', 'Why you want to join', true, null, false),
 ('60000000-0000-4000-8000-000000000011', join_form, 10, 'long_text', 'المساهمة', 'Contribution', false, null, false),
 ('60000000-0000-4000-8000-000000000012', join_form, 11, 'multiple_choice', 'سبق المشاركة التطوعية', 'Volunteered before', false, array['نعم','لا'], false),
 ('60000000-0000-4000-8000-000000000013', join_form, 12, 'long_text', 'الخبرة', 'Experience', false, null, false),
 ('60000000-0000-4000-8000-000000000014', join_form, 13, 'checkboxes', 'المجالات', 'Preferred areas', false, array['التخطيط واقتراح الأفكار.','تنظيم الورش والفعاليات.','التنسيق والتواصل مع المدربين والضيوف.','الاستقبال والضيافة.','تجهيز القاعات والاحتياجات اللوجستية.','إدارة الحضور والتسجيل.','التوثيق والمتابعة.','لا أمتلك تفضيلًا محددًا، ومستعد للتعلم والعمل في مجالات مختلفة.','التصميم الجرافيكي','التصوير الفوتوغرافي','تصوير الفيديو','المونتاج','كتابة المحتوى','إدارة التواصل الاجتماعي','التغطية الإعلامية','التسويق','وجه إعلامي','معلق صوتي','أخرى','التواصل مع الشركاء والرعاة','التواصل مع الجامعات والأندية','استقبال الضيوف والبروتوكول','تنظيم الفعاليات','العلاقة مع الأعضاء','التفاوض'], false),
 ('60000000-0000-4000-8000-000000000015', join_form, 14, 'short_text', 'رابط الأعمال', 'Portfolio link', false, null, false),
 ('60000000-0000-4000-8000-000000000016', join_form, 15, 'long_text', 'القيادة', 'Leadership', false, null, false),
 ('60000000-0000-4000-8000-000000000017', join_form, 16, 'multiple_choice', 'الالتزام', 'Commitment', false, array['أستطيع الالتزام بشكل كامل.','أستطيع الالتزام مع تنظيم وقتي.','قد أواجه صعوبة في بعض الفترات.','لست متأكدًا من قدرتي على الالتزام.'], false),
 ('60000000-0000-4000-8000-000000000018', join_form, 17, 'multiple_choice', 'الساعات الأسبوعية', 'Weekly hours', false, array['أقل من ساعتين.','من ساعتين إلى 4 ساعات.','من 4 إلى 6 ساعات.','أكثر من 6 ساعات.','حسب طبيعة المهام والفعاليات.'], false),
 ('60000000-0000-4000-8000-000000000019', join_form, 18, 'long_text', 'التأخر عن موعد التسليم', 'Late task', false, null, false),
 ('60000000-0000-4000-8000-000000000020', join_form, 19, 'long_text', 'مهمة خارج مجال التفضيل', 'Outside preferred area', false, null, false),
 ('60000000-0000-4000-8000-000000000021', join_form, 20, 'long_text', 'فكرة الفعالية والفائدة', 'Event idea', false, null, false),
 ('60000000-0000-4000-8000-000000000022', join_form, 21, 'long_text', 'الاستعداد للورشة', 'Workshop preparation', false, null, false),
 ('60000000-0000-4000-8000-000000000023', join_form, 22, 'long_text', 'المبادرة عند ملاحظة نقص', 'Initiative', false, null, false),
 ('60000000-0000-4000-8000-000000000024', join_form, 23, 'long_text', 'التعامل مع عدم التزام عضو', 'Team issue', false, null, false),
 ('60000000-0000-4000-8000-000000000025', join_form, 24, 'long_text', 'التعامل مع تغيير مفاجئ', 'Unexpected change', false, null, false);
end;
$$;

-- The submit function of 20261203160000, plus the join form's email check.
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

  -- The old script only took university addresses. Checked before the duplicate check, so an
  -- outside address cannot learn whether a student ID has applied.
  if f.id = '60000000-0000-4000-8000-000000000000' and coalesce(lower(trim(
      club_submit_form.answers->>'60000000-0000-4000-8000-000000000005')), '')
      !~ '@smail[.]ucas[.]edu[.]ps$' then
    raise exception 'form_invalid' using detail = '60000000-0000-4000-8000-000000000005';
  end if;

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

-- Deleting a form deletes its responses, so the API cannot delete the join form or an event
-- form, nor change its kind to get round that. The SQL owner still can.
create function club_private.keep_form() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon','authenticated','service_role')
    and (old.id = '60000000-0000-4000-8000-000000000000' or old.kind = 'event')
    and (tg_op = 'DELETE' or new.kind <> old.kind or new.id <> old.id) then
    raise exception 'form_protected';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger club_forms_keep before delete or update on public.club_forms
 for each row execute function club_private.keep_form();

-- An event's registration form.
alter table public.club_events add column form_slug text unique
 references public.club_forms(slug) on update cascade on delete set null;

-- The default event registration template (student ID and phone number), defined here only.
-- #47 lists it as a saved template. The event's name, phone and attendance settings decide
-- which other questions the new form gets.
create function club_private.create_event_form(event public.club_events) returns text
language plpgsql security definer set search_path = '' as $$
declare
  new_slug text := 'event-' || event.id;
  new_form uuid;
  ar text := left(coalesce(nullif(trim(event.title), ''), trim(event.title_en)), 200);
  en text := left(trim(event.title_en), 200);
begin
  insert into public.club_forms(slug, kind, title, title_en, created_by)
   values (new_slug, 'event', case when length(ar) >= 2 then ar else 'تسجيل الفعالية' end,
     case when length(en) >= 2 then en end, null)
   on conflict (slug) do nothing returning id into new_form;
  if new_form is null then return new_slug; end if;
  insert into public.club_form_questions(form_id, position, kind, label, label_en, required, options, unique_answer)
   select new_form, t.position, t.kind, t.label, t.label_en, true, t.options, t.kind = 'student_id'
   from (values
     (0, 'short_text', 'الاسم الكامل', 'Full name', null::text[], event.registration_name_enabled),
     (1, 'student_id', 'الرقم الجامعي', 'Student ID', null, true),
     (2, 'phone', 'رقم الهاتف', 'Phone number', null, event.registration_phone_enabled),
     (3, 'checkboxes', 'الالتزام بالحضور', 'Attendance commitment',
       array['ألتزم بالحضور في موعد الفعالية'], event.registration_attendance_enabled)
   ) t(position, kind, label, label_en, options, wanted)
   where t.wanted;
  return new_slug;
end;
$$;
revoke all on function club_private.create_event_form(public.club_events) from public, anon, authenticated;

-- A trigger, so events saved by the site that is live during the release get a form too.
create function club_private.event_form_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.form_slug is null and new.registration_enabled then
    new.form_slug := club_private.create_event_form(new);
  elsif tg_op = 'UPDATE' and new.form_slug is not null
    and (new.title, new.title_en) is distinct from (old.title, old.title_en) then
    update public.club_forms f set
      title = case when length(t.ar) >= 2 then t.ar else f.title end,
      title_en = case when length(t.en) >= 2 then t.en end
     from (select left(coalesce(nullif(trim(new.title), ''), trim(new.title_en)), 200) ar,
       left(trim(new.title_en), 200) en) t
     where f.slug = new.form_slug;
  end if;
  return new;
end;
$$;
create trigger club_events_registration_form before insert or update on public.club_events
 for each row execute function club_private.event_form_sync();

-- A deleted event's form closes and keeps its responses.
create function club_private.close_event_form() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.club_forms set opens_at = null, closes_at = now() where slug = old.form_slug;
  return old;
end;
$$;
create trigger club_events_close_form after delete on public.club_events
 for each row execute function club_private.close_event_form();

-- Backfill, without marking the events as edited.
alter table public.club_events disable trigger club_events_audit;
update public.club_events set form_slug = null where registration_enabled;
alter table public.club_events enable trigger club_events_audit;

-- Also closed: the join form while Site settings have applications off, and an event form
-- unless its event is upcoming, has registration on and has not ended (Gaza time, the same
-- rule as src/lib/club/event-timing.ts).
create or replace function club_private.form_state(f public.club_forms) returns text
language sql stable set search_path = '' as $$
 select case
   when (f.opens_at is not null and now() < f.opens_at)
     or (f.closes_at is not null and now() >= f.closes_at)
     or (f.id = '60000000-0000-4000-8000-000000000000' and not exists(
       select 1 from public.club_settings s where s.id = 'public' and s.registration_open))
     or exists(select 1 from public.club_events e where e.form_slug = f.slug and (
       e.status is distinct from 'upcoming'
       or e.registration_enabled is not true
       or coalesce(case
         when e.event_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and e.duration_minutes >= 1
           then now() >= ((e.date + e.event_time::time) at time zone 'Asia/Hebron')
             + make_interval(mins => e.duration_minutes)
         else e.date < (now() at time zone 'Asia/Hebron')::date end, false)))
     then 'closed'
   when f.max_responses is not null and f.max_responses <=
     (select count(*) from public.club_form_responses r where r.form_id = f.id) then 'full'
   else 'open' end;
$$;

/** An event's registration form, as club_form returns it; null when it has none. */
create function public.club_event_form(event_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
 select public.club_form(e.form_slug) from public.club_events e where e.id = event_id;
$$;
revoke all on function public.club_event_form(uuid) from public;
grant execute on function public.club_event_form(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
