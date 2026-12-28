-- Issue #59: the responses board marks each response read or unread and new, accepted or
-- rejected. The marks are shared by every admin who can see the form.
begin;

alter table public.club_form_responses
  add column status text not null default 'new' check (status in ('new', 'accepted', 'rejected')),
  add column is_read boolean not null default false;

-- Column grant: admins change the marks, never what the visitor sent.
grant update (status, is_read) on public.club_form_responses to authenticated;
-- The subquery runs under club_forms' RLS, like the read policy.
create policy club_form_responses_change on public.club_form_responses for update to authenticated
  using (exists (select 1 from public.club_forms f where f.id = form_id))
  with check (exists (select 1 from public.club_forms f where f.id = form_id));

notify pgrst, 'reload schema';
commit;
