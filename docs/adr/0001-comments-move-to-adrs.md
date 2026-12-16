# Code comments are banned; decisions live in ADRs

Status: accepted

The goal is to ban comments that only restate the code. A lint rule cannot judge which comments are useful, so it bans all of them (`local/no-comments` in `eslint.config.js`). Comments drifted from the code, repeated it, or excused shortcuts that then spread. A decision or a limit a reader needs (hosting, our use case) goes in an ADR here. A shortcut goes in a GitHub issue. Lines that tools read are still allowed: `eslint-disable`, `oxlint-disable`, `@ts-expect-error`, `/// <reference>`, `@vite-ignore`, `#__PURE__` and `prettier-ignore`.

## Consequences

- The ban is a ratchet. `eslint-suppressions.json` lists, per file, the comments still waiting to go. ESLint fails if a file gains a comment, and also if a suppression is no longer needed. When you delete comments, run `npx eslint . --prune-suppressions`.
- `supabase/migrations/**` is exempt: a migration that has run is never edited (AGENTS.md). CSS and SQL are not linted, so the ban does not reach them yet.
- To run the clean-up again, use `/delete-comment` (`.claude/skills/delete-comment/SKILL.md`).
