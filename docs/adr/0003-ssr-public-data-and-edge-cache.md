# Public data is fetched during SSR and cached at the edge

Status: accepted

Without server data, the first HTML was a spinner. The visitor waited for the bundle, hydration, and only then a Supabase round trip. The worker sits much closer to the database than the visitor, so `ssr-data.ts` warms the public payload during SSR. The router dehydrates the query cache into the document, so the client renders the loader's data without refetching it.

## Consequences

- Caches, from fastest to slowest:
  - The isolate holds the payload *promise* for 60 s. That merges concurrent requests into one fetch. A failed fetch is not cached.
  - The Cache API entry is shared by the isolates in a data centre and survives restarts. It is the only cache authority, so origin fetches bypass the browser and runtime caches.
  - Hydrated clients may keep a snapshot for 60 s more and poll every minute. An admin save refreshes only the browser that saved.
- An item published inside the cache minute would otherwise 404 for the first visitor. A not-found item forces one refetch past every cache.
- SSR fetch failures are swallowed on purpose. The client query in `ClubProvider` renders the error and setup states, so a database hiccup falls back to the client fetch instead of an error boundary.
- `server.ts` caches only anonymous public documents. The theme cookie is part of the cache key because SSR writes it on `<html>`. So the browser must revalidate each time: its cache key does not include the cookie. Admin pages are never cached.
- Only queries are dehydrated. Mutation keys are typed too loosely for the router's serializability check.
- The sitemap comes from the `sitemap` Edge Function. `server.ts` forwards it with the site URL and restores the XML content type, because Supabase's gateway serves function responses as `text/plain`. `server.ts` reads the body before caching a 200, inside the deadline and error boundary.
- See also [ADR 0015](0015-public-reads-skip-the-supabase-sdk.md) and [ADR 0016](0016-empty-and-private-pages-answer-404-or-noindex.md).
