import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/club/")({
  beforeLoad: () => {
    throw redirect({ href: "/", statusCode: 301 });
  },
});
