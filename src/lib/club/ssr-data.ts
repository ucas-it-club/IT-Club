import type { QueryClient } from "@tanstack/react-query";
import { clubPublicKey } from "@/lib/club/query-keys";
import { configured, loadPublic } from "@/lib/club/public-api";

const TTL = 60;
const cacheOrigin = import.meta.env.VITE_SITE_URL || "https://ucas.itclub-143.workers.dev";
const publicCachePath = "/.club-cache/data/v1";

type Public = Awaited<ReturnType<typeof loadPublic>>;

let inflight: { at: number; value: Promise<Public> } | undefined;

function defaultCache(): Cache | undefined {
  return (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
}

async function edgePublicData(fresh: boolean): Promise<Public> {
  const cache = defaultCache();
  const key = cache ? new Request(new URL(publicCachePath, cacheOrigin)) : undefined;

  if (!fresh && cache && key) {
    const cached = await cache.match(key);

    if (cached) return (await cached.json()) as Public;
  }

  const value = await loadPublic((input, init) => fetch(input, { ...init, cache: "no-store" }));

  if (cache && key) {
    await cache.put(
      key,
      Response.json(value, {
        headers: { "cache-control": `public, max-age=${TTL}` },
      }),
    );
  }

  return value;
}

function publicData(fresh = false) {
  if (!import.meta.env.SSR) return loadPublic();

  const now = Date.now();

  if (!fresh && inflight && now - inflight.at < TTL * 1000) return inflight.value;

  const value = edgePublicData(fresh);
  inflight = { at: now, value };
  value.catch(() => {
    if (inflight?.value === value) inflight = undefined;
  });

  return value;
}

export function loadClubData(queryClient: QueryClient) {
  if (!configured) return;

  return queryClient
    .ensureQueryData({
      queryKey: clubPublicKey,
      queryFn: () => publicData(),
      staleTime: TTL * 1000,
    })
    .catch(() => undefined);
}

export function refreshClubData(queryClient: QueryClient) {
  if (!configured) return;

  return queryClient
    .fetchQuery({ queryKey: clubPublicKey, queryFn: () => publicData(true), staleTime: 0 })
    .catch(() => undefined);
}
