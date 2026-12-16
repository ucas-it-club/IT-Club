import type { Content } from "@/lib/club/model";
import { HomeStories } from "./HomeNews";
import { StoryTrial } from "./StoryTrial";

export type StoryAreaProps = {
  kind: "news" | "events";
  items: Content[];
  title: string;
  flip?: boolean;
};

export function StoryArea(props: StoryAreaProps) {
  return import.meta.env.DEV ? <StoryTrial {...props} /> : <HomeStories {...props} single />;
}
