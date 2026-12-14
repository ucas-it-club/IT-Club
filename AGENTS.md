<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Supabase production

Change the production database only through migration files in
`supabase/migrations`, merged to `master`. The supervisor then applies them from
a laptop with `supabase db push` (see `docs/supabase-migrations.md`); agents do
not apply them. Never change production schema, policies, functions or Edge
Functions from the Supabase dashboard, the SQL editor or an MCP connection: that
puts the migration history out of step with the repo and breaks the next push.
Never edit a migration file that has already run; fix forward with a new one.
To test a migration on local Postgres with copies of live rows, follow "Test a
migration locally" in `docs/supabase-migrations.md`.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `ucas-it-club/IT-Club`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at repo root. See `docs/agents/domain.md`.
