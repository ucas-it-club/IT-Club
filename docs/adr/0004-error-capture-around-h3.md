# Errors are captured out of band, around h3

Status: accepted

h3 turns a throw inside a handler into an ordinary 500 response (`{"unhandled":true,"message":"HTTPError"}`). A try/catch never sees it, and the logged error has no stack or cause. `error-capture.ts` wraps `console.error`, so every layer's logged error is recorded, h3's internal logging included. It expands each error into message, stack and full cause chain before logging. `server.ts` takes the last captured error to render the error page. `vite.config.ts` points TanStack Start's server entry at `src/server.ts` for this wrapper.

## Consequences

- Production React does not rethrow errors caught by a boundary to `window.onerror`. `lovable-error-reporting.ts` forwards them to lovable.js's hook, which exists only inside the editor preview.
- A thrown `Response` stringifies as `[object Response]`, so the reporter sends its status and URL instead.
- `src/start.ts` re-adds Start's cross-site request protection for server functions. Defining the file switches off the default one.
