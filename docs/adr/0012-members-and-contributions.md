# Member records, skills, import and the Contribution log are admin-only

Status: accepted

Issues #55, #96, #98 and #100 add club records that visitors must never see. The database enforces each rule; the admin screen only hides what the database would refuse.

## Consequences

- **Member status (#96).** Each member is active, inactive, alumni or withdrawn. Only super admins delete a member; other admins change the status. Membership length counts whole months from the join date, compared as `YYYY-MM-DD` text so time zones cannot shift a day.
- **Private details (#96).** WhatsApp, shirt size, equipment and internal notes are in `club_member_private`, which only super admins can read or write.
- **Skills (#98).** Only admins read skills and software. Editors and super admins edit the skill list. Only an admin who can manage a member sets that member's levels. A level filter matches that level or higher.
- **Import (#55).** A CSV import saves every valid row in one transaction, or none. The preview repeats the database checks so problems show before saving. A row counts as a duplicate only against rows that will be saved. Imported members start hidden from the team page. The WhatsApp column is dropped for admins who are not super admins.
- **Contribution log (#100).** `club_event_people` records who did what at an Event. A picked member's name, bio and links are copied, so later profile edits do not change past Events. Visitors see only presenters and organizers marked as shown; details and hours are admin-only. A save sends each row's id back, so the row keeps its approver.
- **Hours.** Contribution hours are totalled by each member's current Committee. Rows without hours, or whose member was deleted, count nowhere.
