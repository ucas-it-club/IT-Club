# The URL is the language

Arabic is served at the root and English under `/en`. The address alone decides the language: there is no cookie and no stored preference. So every URL shows one language to everyone, search engines included, and each language has its own indexable address. `paths.ts` holds every public URL. Inside the app, a page is a "page path" without the language (`""`, `about`, `members`, `news/<slug>`). URL names follow what visitors see, so the members collection is served at `/team`.

## Consequences

- `ClubProvider`, `__root.tsx` (`lang`/`dir` on `<html>`) and the server all read the language from the address.
- Paths are case-sensitive: `/About` is a 404, not `/about`. Each page has one address.
- Scroll restoration is instant. The site's CSS smooth scrolling would otherwise animate every jump back to the top on navigation.
- Old addresses move permanently (301), in one hop:
  - `/club/...` goes to the new Arabic path. Old links carried no language, and Arabic is the default.
  - `/about/` goes to `/about`. `server.ts` does this, because the router only issues a temporary 307, which tells search engines to keep the slashed URL.
  - The old `workers.dev` host goes to the site domain once `VITE_SITE_URL` names one. Only that exact host moves: Cloudflare's per-version preview URLs also end in `.workers.dev` and must keep working.
- Item addresses use the item's one-based position in its collection.
- Figures use English digits in both languages. Arabic dates use the standard month names, not the Levantine ones (أيار, حزيران) the locale gives. "Has ended" is judged in the club's time zone, Asia/Hebron.
- In route files, `loader` comes before `head`: the router infers `head`'s `loaderData` type from object order.
