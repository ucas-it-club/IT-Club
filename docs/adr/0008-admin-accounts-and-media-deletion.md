# Admin accounts and media deletion run in Edge Functions

Status: accepted

Only a verified general administrator may create or delete editor accounts. A public team committee never grants admin rights; only rows in `club_admins` do.

## Consequences

- `media-accounts` deletes the Auth identity first. The `club_admins` foreign key cascades in the same transaction, so a failed deletion leaves the account visible for a retry.
- If creating the assignment fails, the new identity is kept, because it has no admin rights. An account is never deleted as an automatic rollback.
- `delete-media` runs Storage's DELETE on the server, so a failed browser preflight cannot interrupt it. An RPC checks editor access and that no published content uses the file. The database lets the row be removed only after the Storage object is gone.
- The date order of the admin Event and News lists is remembered only in the admin's browser. It is never saved to the database, so it cannot change what the public site shows.
