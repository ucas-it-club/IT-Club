# UCAS IT Club

**[ucasit.club](https://ucasit.club/)** · [العربية](https://ucasit.club/) · [English](https://ucasit.club/en) · [Local setup](#local-setup) · [Contributing](#contributing)

الموقع الرسمي للنادي التكنولوجي في الكلية الجامعية للعلوم التطبيقية. تابع أخبار النادي وفعالياته وتعرّف على الفريق باللغتين العربية والإنجليزية.

The student technology club at the University College of Applied Sciences (UCAS) uses this site to publish news, announce events and welcome new members. Club volunteers manage both languages from one dashboard.

| [العربية](https://ucasit.club/) | [English](https://ucasit.club/en) |
| --- | --- |
| [**الرئيسية**<br>![الرئيسية](docs/readme/home-ar.jpg)](https://ucasit.club/) | [**Home**<br>![Home](docs/readme/home-en.jpg)](https://ucasit.club/en) |
| [**الفعاليات**<br>![الفعاليات](docs/readme/events-ar.jpg)](https://ucasit.club/events) | [**Events**<br>![Events](docs/readme/events-en.jpg)](https://ucasit.club/en/events) |
| [**الأخبار**<br>![الأخبار](docs/readme/news-ar.jpg)](https://ucasit.club/news) | [**News**<br>![News](docs/readme/news-en.jpg)](https://ucasit.club/en/news) |
| [**تواصل معنا**<br>![تواصل معنا](docs/readme/contact-ar.jpg)](https://ucasit.club/contact) | [**Contact us**<br>![Contact us](docs/readme/contact-en.jpg)](https://ucasit.club/en/contact) |

## Explore the site

- **Students** can browse [events](https://ucasit.club/en/events), read [club news](https://ucasit.club/en/news) and [meet the team](https://ucasit.club/en/team).
- **Organizers** can manage announcements, event registration and member profiles through the restricted [/admin](https://ucasit.club/admin) dashboard.
- **Editors** can upload JPG, PNG and WebP images up to 5 MB, reuse them across pages and see where each image appears before removing it.

Arabic is the default language. Add `/en` before a public route to open its English version, for example [الأخبار](https://ucasit.club/news) and [News](https://ucasit.club/en/news).

## Local setup

Use Git, [Node.js 24](https://nodejs.org/) with npm, and [Bun](https://bun.sh/). You also need a development Supabase project with the [database migrations](supabase/migrations) applied.

### 1. Install dependencies

```bash
git clone https://github.com/ucas-it-club/IT-Club.git
cd IT-Club
bun install --frozen-lockfile
```

### 2. Configure the environment

Copy [.env.example](.env.example) to `.env.local` in the repository root. Set the following values for your development project.

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
VITE_SITE_URL=http://localhost:5173
```

> [!IMPORTANT]
> The browser can read `VITE_*` values. Keep service-role keys and database passwords out of these variables. Never commit `.env.local`.

### 3. Start the site

```bash
npm run dev
```

Open the URL printed by Vite. Check both `/` and `/en`. If Vite selects another port, update `VITE_SITE_URL` to match and restart the server.

## How it works

| Area | Implementation |
| --- | --- |
| Public pages | React and TypeScript with TanStack Start for server rendering, TanStack Router for localized routes and React Query for shared data |
| Administration | Supabase Auth identifies users. PostgreSQL Row Level Security enforces access to club records. |
| Media | Supabase Storage holds images. PostgreSQL records which members, events, articles and partners use each image. |
| Registration | Google Apps Script sends membership and event registrations to Google Sheets. The legacy `club_submissions` table is outside this workflow. |

Read the [architecture guide](docs/architecture.md) for request paths and module boundaries. The [product overview](PRODUCT.md) and [glossary](GLOSSARY.md) explain club workflows and terminology.

## Development checks

Run `npm run check` before opening a pull request. This matches the [GitHub Actions workflow](.github/workflows/check.yml).

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check TypeScript types |
| `npm test` | Run Node tests, including PGlite database and permission tests |
| `npm run lint` | Check code with ESLint |
| `npm run build` | Build the production application |
| `npm run test:e2e` | Run Playwright browser tests separately |

## Contributing

1. Find or open a [GitHub issue](https://github.com/ucas-it-club/IT-Club/issues) describing the problem and expected behavior.
2. Create a focused branch from the latest `master`.
3. Add tests for changed behavior. For interface changes, verify Arabic right-to-left and English left-to-right layouts on desktop and mobile.
4. Run `npm run check` and open a pull request against `master`. Link the issue, summarize your tests and include screenshots for visual changes.

### Database changes

Add a new migration in [supabase/migrations](supabase/migrations) and follow the [local testing and release guide](docs/supabase-migrations.md). Never edit a migration that has already run. After merge to `master`, the supervisor applies production migrations from their laptop. Avoid direct production edits through the dashboard or SQL editor.

## Help and maintainers

For club questions, use the [contact page](https://ucasit.club/en/contact). For reproducible bugs, include the affected URL, language, browser and steps in a [GitHub issue](https://github.com/ucas-it-club/IT-Club/issues/new). Remove private data from screenshots.

Maintained by [UCAS IT Club](https://github.com/ucas-it-club). Original author: [Hala Dalloul](https://github.com/hala-dalloul).

## License

[MIT](LICENSE) © 2026 Hala Dalloul
