# Import the old Google Sheets rows (#60)

Run once, after the migration `20261228090000_join_and_event_forms.sql` is on production and
Apps Script intake is closed. You run it; agents do not.

## 1. Export the tabs

In each spreadsheet open a tab, then File > Download > Comma-separated values. Put all the
files in one folder **outside the repository**: they hold applicant data.

| Spreadsheet  | Tabs to export                                     |
| ------------ | -------------------------------------------------- |
| Applications | `الإعلام`, `العلاقات العامة`, `الأنشطة`            |
| Join         | `طلبات الموقع`, `طلبات اللجان`, every `فعالية - …` |

Skip the contact spreadsheet and empty tabs that have no header row.

## 2. Dry run

Needs the laptop setup in [supabase-migrations.md](supabase-migrations.md) and Node 22.18 or
later. From the repository root:

```bash
node scripts/import-sheets.mjs ~/club-csv > ~/club-csv/import.sql
npx supabase@2.121.0 db query --linked --file "$HOME/club-csv/import.sql"
```

The first command prints each file's row count and any problem. It writes no SQL if a row has
no request id or an unreadable date (expected: `2026-11-01 10:30` or
`2026-11-01T08:30:00.000Z`), a cell has data under an unknown column, an event phone has no
970 or 972 code, or a file has unknown headers. Fix it and run again.

The second command returns one `report` value: `DRY RUN, nothing was saved.` followed by one
line per file:

```
activities.csv: 12 rows = 12 new + 0 already in the database + 0 repeated
```

Check each row count against the Sheet tab, without its header row.

## 3. Import

```bash
node scripts/import-sheets.mjs ~/club-csv --apply > ~/club-csv/import.sql
npx supabase@2.121.0 db query --linked --file "$HOME/club-csv/import.sql"
```

It is all or nothing: a count mismatch or a sheet of a deleted event saves nothing.

**Read the report, not the exit code.** It starts with `Imported.` on success and
`Nothing was imported.` on failure, and the command succeeds either way. To confirm, repeat
step 2: every line must read `0 new`. Then delete `~/club-csv`.

### Applicant data and database logs

The SQL holds the applicant data, and Postgres logs the whole text of a statement that fails.
The script catches its own errors and returns them in the report, so a dry run or a failed
import writes no statement to the log. A timeout or a cancelled query cannot be caught: after
one, the database logs hold the data until Supabase's log retention removes them.

Postgres also keeps the text of a statement that completes in `pg_stat_statements` (Supabase's
query performance report). After the last dry run or import, clear it, which resets all query
statistics:

```bash
npx supabase@2.121.0 db query --linked "select pg_stat_statements_reset()"
```

## What it does with odd rows

- In application rows, a WhatsApp or phone number written as a local mobile (`059…`, `056…`, with or without the 0) gets `+970`. `972` is never assumed.
- The same request id twice is imported once and counted as repeated.
- The same student ID in several applications is kept, and listed by the first command.
- Running it again adds only rows that are not there. A response an admin deleted since the
  last run comes back.
- Old Event registrations have no student ID. A name, phone or attendance value whose question
  (same kind and Arabic label) the event form lacks gets that question added.
- An event whose registration is now off gets a closed form to hold its sign-ups.
- A sheet of a deleted event stops the import: take that file out of the folder.
- Imported applications count toward the join limit.
