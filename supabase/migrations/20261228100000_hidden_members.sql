-- #126: visitors no longer receive members switched off the Team page. Admins read every
-- member through club_members_admin_read with their own session.
alter policy club_members_read on public.club_members using (show_on_team);

notify pgrst, 'reload schema';
