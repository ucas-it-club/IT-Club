# A Member's Committee and position come from dated rows, copied onto the Member

Status: accepted

Issue #97. `club_member_history` holds dated rows: Committee and position, or Development team membership. A row with no end date is current. `club_members.committee`, `is_founder`, `role` and `role_en` stay as a copy the database keeps, because the live site, the permission rules and the CSV import read them.

## Consequences

- A change to the rows rewrites the copy. A write to `committee` or `is_founder` (a new member, the import) writes rows.
- The admin editor never sends `committee` or `is_founder` when it updates a member, and sends the title only when the admin retyped it. A position change replaces a typed title.
- President, vice president and Committee head put the Member on the Board. A deputy stays with the Committee.
- President and vice president belong to no Committee. A carried-over Board member with any other title, and a new member created as Board, have no row until an admin adds one.
- Committee ids are fixed, because roles, the join form and the import depend on them. Editors and super admins edit the names. The join form still stores the built-in Arabic name as its answer, and built-in names stay accepted in the import.
- Committee editors add deputy and member rows inside their Committees. Ending a Committee row without a new one is for editors and super admins.
- Visitors never read the rows, so no dates are public.
- If the public read of Committee names fails, the site shows the built-in names.
