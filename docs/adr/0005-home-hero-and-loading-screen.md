# Home hero, loading screen and motion

The home page opens with the club logo, assembled from its own pieces. It then hands over to a hero that shows the name between the logo's two brackets (after uos.acm.org). Motion is GSAP, imported on demand so it never enters the entry bundle.

- **Loading screen (`BootScreen`).** Plain markup plus one inline script, so it paints from the first byte and runs before React hydrates. Progress is a weighted sum of four real signals: document parsed, eager images loaded, window load plus fonts ready, and the app calling `window.__bootDone()`. There is no minimum time. It leaves after 8 s regardless, shows once per session, and never covers the page without JavaScript.
- **Hand-over (`HeroOpening`).** The logo stays where the loading screen left it. The loading ring becomes a diamond that fills with the page background and grows to cover the screen, so the page opens in either theme. Then each piece flies to its bracket. It runs only after a visit showed the loading screen, and only in live mode. It is portalled, because `<main>` keeps a transform from its entrance, which would pin `position: fixed` to `<main>`.
- **Hero modes (`BracketHero`).** The client decides the mode, so the server render is always the plain first screen:
  - `pending`: the name only.
  - `live`: 1024px and wider. Sticky stage driven by ScrollTrigger.
  - `static`: narrower screens, reduced motion, a weak device, or GSAP failing to load.

  The mode follows the width live. A failed script must never leave a tall empty track or a hidden name. A reload restarts the story; back and forward keep their place.
- **Arms (`hero-story.ts`, `hugShift`).** An arm moves only when a line would come closer than `gap - slack`. It then opens to `gap + slack`, never closes in, and never passes the content edge. The parallax moves the images inside the arms, and the scroll timeline moves the arms themselves, so the two never fight. Drift uses `yPercent` because the parallax owns `y`.
- **Scrollbar width.** A ResizeObserver tracks it, because the opening's scroll lock fires no resize event. Writes are deferred so the observer does not fire on its own write.
- **Shared motion.**
  - `Reveal` uses one shared observer, not a library.
  - `CountUp` keeps the real figure in SSR and without JavaScript. Rendering 0 put "0 members" in front of crawlers.
  - The home cards (`card-slide.ts`) move the real cards with FLIP. View Transitions drew snapshots above the sticky header (#61).
  - `ContentReel` measures its travel every frame, because images and data change the height of the content above it.
  - Reduced motion turns every one of these off.
- **Assets.** The four logo pieces are preloaded with the stylesheet. Cairo is self-hosted, one variable file per script, so no render-blocking third-party stylesheet loads.
