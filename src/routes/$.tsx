import { createFileRoute } from "@tanstack/react-router";
import { ContentPage, Missing } from "@/components/club/ClubSite";
import { loadPage, pageHead } from "@/lib/club/page-route";

export const Route = createFileRoute("/$")({
  loader: ({ context, params }) => loadPage(context.queryClient, "ar", params._splat ?? ""),
  head: ({ params, match, loaderData }) =>
    pageHead("ar", params._splat ?? "", match.status === "notFound", loaderData),
  component: ContentPage,
  notFoundComponent: Missing,
});
