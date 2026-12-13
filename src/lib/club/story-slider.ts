import { eventDisplayStatus, eventHasEnded } from "./event-timing";
import type { Content } from "./model";

const byDate = (a: Content, b: Content) => (a.date || "").localeCompare(b.date || "");

export function storyEvents(events: Content[], now = new Date()) {
  const live = events.filter((e) => !eventHasEnded(e, now)).sort(byDate);
  const past = events
    .filter((e) => eventHasEnded(e, now))
    .sort(byDate)
    .reverse();
  if (live.length) return { story: live, archive: past };
  return { story: past.slice(0, 1), archive: past.slice(1) };
}

export function homeEvents(events: Content[], now = new Date()) {
  const { story, archive } = storyEvents(events, now);
  return [...story, ...archive].slice(0, Math.max(3, story.length));
}

export function storyMark(event: Content, now = new Date()) {
  return eventHasEnded(event, now) ? "past" : eventDisplayStatus(event, now);
}
