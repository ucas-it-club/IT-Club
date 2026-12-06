# Public data is fetched during SSR and cached at the edge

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
- In the browser, route loaders reuse React Query and never create a second Supabase client.
- The root loader returns only the few contact facts `head` needs. The payload already ships once, in the query cache.
- The sitemap comes from the `sitemap` Edge Function. `server.ts` forwards it with the site URL and restores the XML content type, because Supabase's gateway serves function responses as `text/plain`. `server.ts` reads the body before caching a 200, inside the deadline and error boundary.
- `server.ts` exports its pure cache guards, so the Node tests cover them without a Cloudflare runtime.
- The public read path uses plain `fetch` to PostgREST, not the Supabase SDK. The SDK added 58 KB gzipped to every page; it is still used, code-split, behind `/admin`.
- A path that names nothing answers 404, not a 200 "not found" page that search engines would index. An empty collection also answers 404 and stays out of navigation.
- Individual member pages are `noindex`, because they carry students' names and photos. A member whose profile is switched off answers 404 at every address.
