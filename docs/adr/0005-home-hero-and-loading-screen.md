# Home hero, loading screen and motion

Status: accepted

The home page opens with the club logo, assembled from its own pieces. It then hands over to a hero that shows the name between the logo's two brackets (after uos.acm.org). Motion is GSAP, imported on demand so it never enters the entry bundle.

## Consequences

- **Loading screen (`BootScreen`).** Plain markup plus one inline script, so it paints from the first byte and runs before React hydrates. Progress is a weighted sum of real signals, with no minimum time. It leaves after 8 s regardless, shows once per session, and never covers the page without JavaScript.
- **Hero modes (`BracketHero`).** The client decides the mode, so the server render is always the plain first screen. `live` is the scroll-driven stage at 1024px and wider. `static` is narrower screens, reduced motion, a weak device, or GSAP failing to load. A failed script must never leave a tall empty track or a hidden name.
- **Hand-over (`HeroOpening`).** It runs only after a visit showed the loading screen, and only in `live` mode. It is portalled, because `<main>` keeps a transform from its entrance, which would pin `position: fixed` to `<main>`.
- **Server-visible content.** `CountUp` keeps the real figure in SSR and without JavaScript. Rendering 0 put "0 members" in front of crawlers.
- **Real cards, not snapshots.** The home cards (`card-slide.ts`) move the real cards with FLIP. View Transitions drew snapshots above the sticky header (#61).
- Reduced motion turns every animation off.
- Fonts: Cairo is self-hosted, one variable file per script, so no render-blocking third-party stylesheet loads.
