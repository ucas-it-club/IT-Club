# Google Analytics behind a consent banner

Status: accepted. Supersedes 0006.

The club wants marketing numbers: where visitors come from, which pages they read and which campaigns work. GoatCounter and the own visit counter answer "how many", not "from where". Google Analytics 4 answers both, and the team already reads it. It sets `_ga` cookies and sends data to Google, so the 0006 reasoning flips: it needs a consent gate.

`PrivacyNotice` now asks once, with "Allow" and "No thanks", and stores the answer in `localStorage` under `ucas-analytics`. `src/lib/club/analytics.ts` loads `gtag.js` only after "Allow". Before that, nothing is sent to Google. We chose this over Google Consent Mode's cookieless pings, which send data before the visitor answers. `PrivacyPage` shows the choice and can change it; turning analytics off clears the `_ga` cookies on every parent domain of the host and reloads, so the script is gone.

## Consequences

- The Measurement ID is public (it ships in every page), so it lives in the code. `VITE_GA_MEASUREMENT_ID` overrides it at build time; `off` disables GA.
- GA never loads in `vite dev`, on Lovable preview hosts or in `?test` mode, so staff testing does not pollute the numbers. Check GA on a production build (`npm run build` then `npm run preview`) or on the live site.
- `gtag` must push the `arguments` object, not an array: `gtag.js` ignores arrays. That is why it is a plain function with an `eslint-disable` for `prefer-rest-params`.
- Route changes in this single-page app are counted by GA4 enhanced measurement ("page changes based on browser history events", on by default). Do not add manual `page_view` events, or pages count twice.
- Google signals and ad personalisation are off in the `config` call, so visits are not linked to Google accounts.
- Visitors who dismissed the old notice see the new banner once, because the old `ucas-privacy-seen` key no longer counts as an answer.
- The Search Console ownership token (`google-site-verification` meta tag, URL-prefix property for `https://ucasit.club/`) is public for the same reason and also lives in the code, in `verificationMeta` in `seo.ts`. `VITE_GOOGLE_SITE_VERIFICATION` overrides it. Do not use Search Console's "Google Analytics" verification: GA loads only after consent, so Google cannot see it.
