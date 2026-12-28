begin;

alter policy club_members_read on public.club_members to anon;

create policy club_members_admin_read on public.club_members
for select to authenticated
using ((select exists (
  select 1 from public.club_admins where id = auth.uid()
)));

alter policy club_skills_read on public.club_skills
using ((select exists (
  select 1 from public.club_admins where id = auth.uid()
)));

alter policy club_member_skills_read on public.club_member_skills
using ((select exists (
  select 1 from public.club_admins where id = auth.uid()
)));

commit;
