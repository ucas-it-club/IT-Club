# Committee applications go through Google Apps Script

Status: the join page no longer asks Apps Script whether applications are open; see [ADR 0014](0014-applications-open-from-the-setting.md).

Join applications and the open/closed flag live in a Google Sheet behind an Apps Script (`apply` action). Reviewers already work in the sheet, so the site validates against the sheet's own schema and writes rows there. Supabase never sees form data; only the admin session authenticates through Supabase.

## Consequences

- Apps Script takes about 3 s per call and has a daily quota. `registration.ts` fetches the flag once per session and never polls it. The join form checks again on submit, and a "closed" answer from submit wins over the cache.
- When an admin changes registration, `RegistrationAdmin` mirrors the state into `club_settings`, so public pages need no Apps Script call. If the mirror fails, the save still counts as done: Apps Script is the source of truth.
- Each submission keeps one request id across retries, so a flaky connection cannot write two rows.
- Each wizard step is validated with the same schema `submitApplication` parses. Role names are sent in Arabic, because reviewers read the sheet in Arabic. Hints are Arabic only.
- Every applicant answers the same core questions, so reviewers compare people equally.
- When the admin saves the Apps Script settings, `registrationOpen` is copied into the club settings. Public pages show or hide the join prompt from the payload they already load. Apps Script stays authoritative: the join page still asks it.
