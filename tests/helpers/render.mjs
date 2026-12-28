import { createElement as h } from "react";
import { prerenderToNodeStream } from "react-dom/static";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { requestHandler } from "@tanstack/react-start/server";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

let server;

export async function load(path) {
  server ??= await createServer({
    configFile: false,
    root: process.cwd(),
    logLevel: "error",
    plugins: [tsconfigPaths(), react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true, include: [] },
  });

  return server.ssrLoadModule(path);
}

export async function close() {
  await server?.close();
  server = undefined;
}

export const club = (data = {}, settings = {}) => ({
  data: { members: [], events: [], news: [], partners: [], ...data },
  settings,
});

async function html(url, element) {
  let markup = "";

  await requestHandler(async () => {
    const router = createRouter({
      routeTree: createRootRoute({ component: () => element }),
      history: createMemoryHistory({ initialEntries: [url] }),
    });
    await router.load();
    const { prelude } = await prerenderToNodeStream(h(RouterProvider, { router }), {
      progressiveChunkSize: Infinity,
    });
    for await (const chunk of prelude) markup += chunk;
    return new Response("");
  })(new Request(`http://localhost${url}`));

  return markup;
}

export async function render(
  element,
  {
    lang = "ar",
    data = club().data,
    settings = {},
    settingsLoaded = true,
    loading = false,
    error = false,
  } = {},
) {
  const { ClubContext } = await load("/src/components/club/club-context.ts");
  const { emptySettings } = await load("/src/lib/club/model.ts");
  const value = {
    lang,
    data,
    settings: { ...emptySettings, ...settings },
    visitorCount: null,
    settingsLoaded,
    loading,
    error,
    setupRequired: false,
  };

  return html(lang === "en" ? "/en" : "/", h(ClubContext.Provider, { value }, element));
}

export async function renderPage(url, loaded = club()) {
  const { ClubSite, ContentPage } = await load("/src/components/club/ClubSite.tsx");
  const { clubPublicKey } = await load("/src/lib/club/public-api.ts");
  const queryClient = new QueryClient();
  if (loaded) queryClient.setQueryData(clubPublicKey, loaded);

  const markup = await html(
    url,
    h(QueryClientProvider, { client: queryClient }, h(ClubSite, null, h(ContentPage))),
  );
  queryClient.clear();

  return markup;
}

export const text = (markup) =>
  markup
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");

export const hrefs = (markup) => [...markup.matchAll(/href="([^"]*)"/g)].map(([, href]) => href);
