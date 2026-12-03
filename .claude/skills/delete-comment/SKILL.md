---
name: delete-comment
description: Clear the next batch of code comments held in eslint-suppressions.json: delete each one, move decisions into ADRs and file issues for shortcuts.
disable-model-invocation: true
---

# Delete comments

This repo bans code comments (`docs/adr/0001-comments-move-to-adrs.md`). The lint rule `local/no-comments` enforces the ban. `eslint-suppressions.json` is the ratchet: it lists, per file, the comments still left. Each run clears a batch of files from it.

## 1. Pick the batch

The argument names files or a folder. With no argument, take the files in `eslint-suppressions.json` with the most `local/no-comments` entries, about 20 files.

Leave out any file that an open PR changes. Get the list with `gh pr list --state open --json headRefName`, then run `git diff --name-only origin/master...origin/<branch>` for each branch. Deleting comments under an open PR only causes merge conflicts.

Never touch `supabase/migrations/**`: a migration that has run is never edited (AGENTS.md).

Done when you hold a list of files and each one appears in `eslint-suppressions.json`.

## 2. Categorise every comment

Read every comment in the batch, with the code around it. Give each one exactly one category:

- **Tautology**: it says what the code already shows.
- **Stale**: it describes code, behaviour or history that is no longer true.
- **Excuse**: it lets a shortcut stand, such as a `SAFETY:` cast, a "for now", a prototype flag, draft content or a workaround for a library bug.
- **Decision record**: it explains an important choice that is not obvious from the code.

Lines that tools read are not comments for this job, so keep them: `eslint-`, `oxlint-`, `@ts-expect-error`, `/// <reference>`, `@vite-ignore`, `#__PURE__`, `prettier-ignore`. The rule's `TOOL_DIRECTIVE` in `eslint.config.js` is the full list.

Done when every comment in the batch has a category. Check each decision record against the code before you trust it.

## 3. Act on each category

- **Tautology, Stale**: delete the comment.
- **Decision record**: put the decision in the ADR in `docs/adr/` that covers its area. If no ADR covers it, add the next numbered one. Write the decision and its reason, not the old comment's wording. Then delete the comment.
- **Excuse**: delete the comment. Draft one issue per shortcut: a title, the file and line, and the fix. Show the drafts to the user and file them with `gh issue create` only after a clear yes. Group excuses that share one fix into one issue.

Delete with a parser, not a regex: `//` also appears inside URLs in strings. Remove the whole line when the comment stands alone on it. For JSX `{/* … */}`, remove the braces too. After deleting, run `npx prettier --write` on the batch.

## 4. Tighten the ratchet

Run `npx eslint . --prune-suppressions`. The batch's entries leave `eslint-suppressions.json`.

Then run `npm run check`. Done when it passes, or when every failure also happens on `master`. Name any such failure in the PR.

## 5. Report

Open one PR. In the body, list for each category the comments in it and the lines removed. Add the ADRs you changed and the issues you filed.
