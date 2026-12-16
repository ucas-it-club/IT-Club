import { HeroTrial, type HeroProps } from "./HeroTrial";

export function PageHero(props: HeroProps) {
  return import.meta.env.DEV ? <HeroTrial {...props} /> : props.current;
}
