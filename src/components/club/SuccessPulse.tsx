import { useEffect, useState, type ReactNode } from "react";

export function SuccessPulse({ on, children }: { on: boolean; children: ReactNode }) {
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (on) setRun((n) => n + 1);
  }, [on]);

  if (!run) return <>{children}</>;

  return (
    <div key={run} className="club-pulse-once">
      {children}
    </div>
  );
}
