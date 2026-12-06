import { QueryClient, dehydrate, hydrate, type DehydratedState } from "@tanstack/react-query";

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type SerializedQueries = Json[];
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    scrollRestorationBehavior: "instant",
    defaultViewTransition: true,
    caseSensitive: true,
    defaultPreloadStaleTime: 0,
    dehydrate: () => ({
      queries: dehydrate(queryClient, { shouldDehydrateMutation: () => false })
        .queries as unknown as SerializedQueries,
    }),
    hydrate: (dehydrated) =>
      hydrate(queryClient, {
        queries: dehydrated.queries as unknown as DehydratedState["queries"],
        mutations: [],
      }),
  });

  return router;
};
