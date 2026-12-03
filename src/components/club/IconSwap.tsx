import type { ReactNode } from "react";

export function IconSwap({ on, off }: { on: ReactNode; off: ReactNode }) {
  return (
    <span className="club-icon-swap" aria-hidden="true">
      <span className="club-icon-swap-item" data-on={on ? "" : undefined}>
        {on}
      </span>
      <span className="club-icon-swap-item" data-on={off ? "" : undefined}>
        {off}
      </span>
    </span>
  );
}
