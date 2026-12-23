export const FIRST_MS = 4000;
export const HOLD_MS = 3400;
const GAP_MS = 60_000;
const PEEKS = 2;

const read = (saved: string | null) => {
  const [count = 0, at = 0] = (saved ?? "").split(":").map(Number);
  return { count, at };
};

export function nextPeek(saved: string | null, now: number) {
  const { count, at } = read(saved);
  if (count >= PEEKS) return null;
  return count ? Math.max(FIRST_MS, at + GAP_MS - now) : FIRST_MS;
}

export const afterPeek = (saved: string | null, now: number) => `${read(saved).count + 1}:${now}`;
