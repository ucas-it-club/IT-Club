# A privacy notice, not a consent gate

Status: superseded by 0017

Today the site stores a theme cookie, a random visit id and a dismissal flag. The only third-party counting is GoatCounter on the unlisted `/ask` page, without cookies or identifiers. Nothing here needs consent, and an accept button would cost every visitor a tap and buy nothing. `PrivacyNotice` says what is stored and links to `PrivacyPage`. It mounts after hydration and is fixed-position, so it causes no layout shift. `PrivacyPage` lists only what the code sets. Add a row there when the code adds storage.

Revisit this ADR when real analytics arrives (Cloudflare Web Analytics, PostHog or a self-hosted tool). A cookieless tool likely needs no gate. A tool that sets cookies or identifies visitors would.

## Consequences

- The theme lives in a cookie (one year, `SameSite=Lax`) so SSR renders the right theme. An inline head script applies older stored preferences before first paint and records which theme the document was rendered with, so hydration starts from it.
- Visits are counted 1.5 s after mount, so the count never competes with first paint, fonts or hero images. Editors, automated browsers and preview hosts are not counted.
- `/ask` counts go to GoatCounter through its beacon: no cookie, no script tag. `?test` stops counting in that browser.
- The Site Feedback export for Claude never includes the visitor's name or contact. The item id leads back if a reply is needed. The feedback form uses a honeypot field instead of a CAPTCHA.
