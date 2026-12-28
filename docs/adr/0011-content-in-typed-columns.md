# Content lives in typed columns, and whole-record saves wait for the admin load

Status: accepted

Content tables used to keep each item in one `data` jsonb column (issue #50). Every table now has real columns, `data` is dropped (`20261126120000_drop_content_data`), and so is the legacy `club_content` view. `public-api.ts` maps each app key to its snake_case column.

## Consequences

- A save sends every column, and an absent field as null, so an edit clears what the editor removed. Reads leave null columns unset, as absent keys were in `data`.
- Some columns are never in a save, so the editor cannot reset them: news `featured`, and members' `student_id` and `email`, which visitors cannot read and the editor does not set.
- Private parts are separate kinds with their own reads. Visitors cannot read the member record (status, certificate name, join date), so the admin reads it with its session and merges it into the public data. Members' private details live in `club_member_private`.
- A save replaces the whole record or list. So the member record, private details, skills and an event's people become editable only after their admin read has loaded; otherwise blank inputs would overwrite saved values. After a member save, the admin cache is updated before the refetch, so reopening the member cannot show the old record and save it again.
- Settings follow the same rule, but the settings form saves only the fields it shows, not the whole row, so it cannot undo the team visibility or applications switches. It is not rendered until the settings have loaded.
- An event's people and partners save after the event row, which must exist first. A failed read of event people fails the whole load, so an event never opens with its people missing.
