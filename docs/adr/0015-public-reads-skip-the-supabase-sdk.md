# Public reads use plain fetch, not the Supabase SDK

Status: accepted

The public read path calls PostgREST with plain `fetch`. The SDK added about 58 KB gzipped to every page when it was measured. It is still used, code-split, behind `/admin`.

## Consequences

- In the browser, route loaders reuse React Query and never create a second Supabase client.
- Public code must not import the SDK. Anything that needs it belongs behind `/admin`.
