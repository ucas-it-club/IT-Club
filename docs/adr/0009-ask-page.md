# /ask is a static, unlisted, closed screen

`/ask` is an ice-breaker for field events. It has no site chrome and is not linked anywhere. To change the questions, edit `ice-questions.ts` and redeploy: there is no database. Question ids come from their position, so appending is safe. `active` picks the question set.

## Consequences

- The page traps navigation on purpose. An extra history entry is re-added on every back press, and sideways drags never trigger the browser's back swipe.
- The order is shuffled after mount, because the server and the browser must render the same HTML.
- The page is `noindex`, but `robots.txt` must not block it: crawlers have to reach the page to read the `noindex`.
