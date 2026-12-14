# Empty and private pages answer 404 or noindex

Status: accepted

Search engines index whatever answers 200, so a page that names nothing must not say 200.

## Consequences

- A path that names nothing answers 404, not a 200 "not found" page. An empty collection also answers 404 and stays out of navigation.
- Individual member pages are `noindex`, because they carry students' names and photos. A member whose profile is switched off answers 404 at every address.
- The root loader returns only the few contact facts `head` needs. The payload already ships once, in the query cache (see [ADR 0003](0003-ssr-public-data-and-edge-cache.md)).
