# Committee applications go through Google Apps Script

Status: accepted. The join page no longer asks Apps Script whether applications are open; see [ADR 0014](0014-applications-open-from-the-setting.md). Supabase is the target: applications are moving to our own database, tracked in the tickets.

Join applications and the open/closed flag live in a Google Sheet behind an Apps Script (`apply` action). Reviewers already work in the sheet, so the site validates against the sheet's own schema and writes rows there. Supabase never sees form data; only the admin session authenticates through Supabase.

## Consequences

- Apps Script takes about 3 s per call and has a daily quota.
- Each submission keeps one request id across retries, so a flaky connection cannot write two rows.
- Each wizard step is validated with the same schema `submitApplication` parses. Role names are sent in Arabic, because reviewers read the sheet in Arabic. Hints are Arabic only.
- Every applicant answers the same core questions, so reviewers compare people equally.
- When an admin saves the Apps Script settings, `RegistrationAdmin` copies `registrationOpen` into `club_settings`. If the copy fails, the save still counts as done. Public pages read the setting (ADR 0014).
