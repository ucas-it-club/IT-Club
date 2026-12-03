import { createFileRoute } from "@tanstack/react-router";
import { ContentPage, Missing } from "@/components/club/ClubSite";
import { loadPage, pageHead } from "@/lib/club/page-route";

export const Route = createFileRoute("/en/$")({
  loader: ({ context, params }) => loadPage(context.queryClient, "en", params._splat ?? ""),
  head: ({ params, match, loaderData }) =>
    pageHead("en", params._splat ?? "", match.status === "notFound", loaderData),
  component: ContentPage,
  notFoundComponent: Missing,
});
