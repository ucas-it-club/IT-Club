import { Link } from "@tanstack/react-router";
import type { ComponentPropsWithoutRef } from "react";
type Props = Pick<
  ComponentPropsWithoutRef<"a">,
  "className" | "aria-label" | "title" | "aria-current" | "children"
> & { hash: string };
export function DashboardLink(props: Props) {
  return <Link to="." viewTransition={false} activeOptions={{ includeHash: true }} {...props} />;
}
