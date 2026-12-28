# Architecture and maintenance boundaries

This document is the short operational map for changing the application safely.
Product scope and business rules remain in `PRODUCT.md` and
`docs/srs-implementation.md`.

## Runtime paths

### Public website

1. TanStack Router resolves the Arabic or English URL.
2. Route loaders warm the shared React Query entry through `ssr-data.ts`.
3. `public-api.ts` reads public rows through PostgREST without loading the
   Supabase SDK into the public entry bundle.
4. The server entry caches eligible HTML at the Cloudflare edge. Admin pages,
   query-string URLs, failures, redirects, and responses that set cookies are
   never cached as public HTML.
5. `ClubProvider` owns browser refreshes and language/theme-facing state.

### Administration

The admin route loads the administration UI and Supabase SDK only when needed.
The browser UI is not the authorization boundary: PostgreSQL grants, RLS
policies, constraints, and security-definer functions enforce permissions.

### Forms

Forms built in the database (#57) live in `club_forms`, `club_form_questions`
and `club_form_responses`. Visitors have no table rights:

1. `/f/<slug>` renders `FormPage`, which reads the form with `loadForm`
   (`public-api.ts`, RPC `club_form`). Questions are returned only while the
   form is open.
2. `submitForm` posts the answers to the `submit-form` Edge Function, which adds
   the visitor's IP and calls two service-role RPCs: `club_form_attempt` counts
   every attempt against the per-form, per-IP rate limit (before any check, in
   its own transaction so refused attempts still count), then
   `club_submit_form` checks the honeypot, open/full state, answers and
   one-response-per-answer rules, and stores the response.
3. Admins read forms and responses by role through RLS
   (`club_private.can_read_form`).

### Registration

Both are database forms; the site calls no Apps Script.

- The join form is the form with slug `committee-application`. The committee wizard
  is its UI and `src/lib/club/join-form.ts` maps the wizard's fields onto fixed
  question ids. Questions only one committee answers are optional in the database,
  so only the browser requires them. Site settings `registrationOpen` opens and
  closes it; its `max_responses` is the limit.
- An event with registration on gets a form, linked by `club_events.form_slug` and
  created by a trigger. The default template is defined in
  `club_private.create_event_form`. The form closes with the event.

Release order: `supabase db push`, then deploy the site, then import the old
Sheet rows (#60 stage 2). The Sheets are a read-only archive; the code under
`integrations/google-sheets` is removed in stage 3.

## Module boundaries

| Area | Owns | Must not own |
| --- | --- | --- |
| `src/routes` | URL parsing, loaders, page metadata | Business forms or database mutations |
| `src/lib/club/model.ts` | Shared domain types, schemas, pure rules | Network calls or React state |
| `src/lib/club/public-api.ts` | Anonymous public reads, the Site Feedback RPC, `loadForm`, `loadEventForm` and `submitForm` | Authenticated administration |
| `src/lib/club/supabase.ts` | Authenticated CRUD, auth, and storage | Page rendering |
| `src/components/club` | Rendering and interaction orchestration | Authorization guarantees |
| `supabase/migrations` | Database invariants and authorization | Presentation behavior |

Prefer a small domain component or pure helper when a page component starts to
own unrelated state, validation, formatting, and rendering. Keep network calls
in `src/lib/club`, and keep route files thin.

## Change checklist

Before merging a change:

1. Preserve Arabic-first RTL and English LTR behavior.
2. Preserve empty states, missing member photos, and closed registration.
3. Add a new timestamped migration; never rewrite a migration already applied.
4. Keep service-role keys and passwords out of source and all `VITE_*` values.
5. Update both browser-side validation and database constraints when changing
   persisted content.
6. Run `npm run typecheck`, `npm test`, `npm run lint`, and `npm run build`.

## Generated and local artifacts

Do not edit `src/routeTree.gen.ts` manually. Build output, report previews,
temporary PDF renders, and exported spreadsheets are local artifacts and must
remain outside source control unless a specific deliverable is intentionally
being published.
