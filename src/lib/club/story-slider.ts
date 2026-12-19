import { eventDisplayStatus, eventHasEnded } from "./event-timing";
import type { Content } from "./model";

const byDate = (a: Content, b: Content) => (a.date || "").localeCompare(b.date || "");

const storyCards = 3;

export function storyEvents(events: Content[], now = new Date()) {
  const live = events.filter((e) => !eventHasEnded(e, now)).sort(byDate);
  const past = events
    .filter((e) => eventHasEnded(e, now))
    .sort(byDate)
    .reverse();
  return { story: [...live, ...past].slice(0, Math.max(storyCards, live.length)), archive: past };
}

export function storyMark(event: Content, now = new Date()) {
  return eventHasEnded(event, now) ? "past" : eventDisplayStatus(event, now);
}
