# Vite config comes from a Lovable preset package

Status: accepted

The `@lovable.dev/vite-tanstack-config` package is a dependency only. It does not host or deploy the site: production is our own Cloudflare Worker. It already adds these: TanStack devtools, tanstackStart, React, Tailwind, tsconfig paths, nitro (Cloudflare target), `VITE_*` env injection, the `@` alias, dedupe, error loggers and sandbox detection. Adding any of them again in `vite.config.ts` duplicates the plugin and breaks the app. Pass extra settings through `defineConfig({ vite: { ... } })`. `vite.static.config.ts` is a separate static target and leaves the Lovable SSR build unchanged.

## Consequences

- Playwright tests (`npm run test:e2e`) cover layout, RTL and animation, which `node --test` cannot see. They are not part of `npm run check`. They run their own dev server port.
