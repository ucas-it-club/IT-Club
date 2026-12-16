# Team page: notes from uos.acm.org and draft brief

Date: 2026-12-16. Status: decisions confirmed by the supervisor on 2026-12-16. Tickets: #35, #133.
Earlier motion study: `docs/uos-acm-study-2026-11-05.md`.

Take the ideas. Do not copy their code, text or design.

## What their team page does

- **Hero:** a thin facts row, one giant word, a counts strip (faculty, board, teams, members) and one sentence. Events, media, resources and contact reuse the same hero template.
- **Top bar:** hides on scroll down and returns on scroll up.
- **Group strip:** pinned, with a count per group. It moves up into the top bar's place. A tap scrolls to the group and writes `?group=x` in the URL, so each group can be shared.
- **Group section:** on wide screens a sticky side panel (number, name, one line of purpose, counts). Leads are large, members small.
- **Cards:** 4:5, square corners, thin outline, slow image zoom and brighter outline on hover. Cards reveal on scroll.
- **Cards are pre-made images.** Role, name, major and term are baked into each picture by their team. Their look comes from design work per person, not from the page.
- **Closing block:** says whether applications are open, with two buttons.
- **Phone:** the strip swipes sideways and the side panel becomes plain text above the cards.

## Decided

| Topic                  | Decision                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Members in a Committee | One mixed list. No male and female tabs.                                                                                                                                                                                                                                                                                                                                            |
| Member card            | Gridded sheet in the theme's colours (light or dark). The Member stands on its foot: a cut-out photo (transparent background) or, until then, a muted silhouette. Name and role at the foot, each line marked with a highlight, clear of the face. Plain one-colour club logo with a slight shadow in a corner. No other decoration for now; grid texture and extras are for later. |
| Card tap               | Whole card opens the member page. No plus button.                                                                                                                                                                                                                                                                                                                                   |
| Hero                   | Heading in our site's style and brand, with the brackets.                                                                                                                                                                                                                                                                                                                           |
| Group strip            | Pinned, with counts.                                                                                                                                                                                                                                                                                                                                                                |
| Top bar                | Hides on scroll down on all public pages.                                                                                                                                                                                                                                                                                                                                           |
| Faculty group          | Not in the first version (no names yet).                                                                                                                                                                                                                                                                                                                                            |
| Groups                 | Board, Activities, Media, Public relations. Leads appear only in the Board. No Development team.                                                                                                                                                                                                                                                                                    |
| Role on card           | Committee Members get the label from their Committee. Board keeps the typed role.                                                                                                                                                                                                                                                                                                   |
| Side panel             | Sticky beside each group on wide screens, as on their team page.                                                                                                                                                                                                                                                                                                                    |
| Closing block          | Join block that follows Applications open, in our own words.                                                                                                                                                                                                                                                                                                                        |
| Motion                 | Top bar hide, pinned strip, one card reveal, desktop hover zoom.                                                                                                                                                                                                                                                                                                                    |
| Scope                  | `/team` and the top bar only. About and home story later.                                                                                                                                                                                                                                                                                                                           |
| Branch                 | `feat/team-page`; the top bar change is its own commit.                                                                                                                                                                                                                                                                                                                             |

## Draft brief

- **Who:** a UCAS student on a phone who wants to see who is in the club and whether they are like them.
- **Visual world:** the site's own (navy bands, big Cairo type, hairlines, green for links and counts, no gradient text). Member tiles are the one exception to "no cards".
- **Order:** hero, pinned strip, Board, the three Committees, closing block tied to Applications open.
- **Card:** built from data in the page, so Arabic and English both work and a new member needs no design work. A cut-out photo replaces the silhouette.
- **Motion:** top bar hide, strip, one quiet reveal, hover zoom on desktop only. None of it under reduced motion. No GSAP scene, shader or custom cursor.
- **Untouched:** member detail page, admin, database (unless an open question below changes that).

## Facts from live data (2026-12-16)

- 41 Members shown: Board 9, activities 12, media 11, public relations 9.
- No Member has a photo. `PRODUCT.md` still says 36 Members and 1 photo.
- The Board holds the officers and the Committee leads.
- All 11 media Members have the role "public relations committee member". This is a data error for an admin to fix.
- Before the build, the top bar hide existed only behind `?motion=1`. It is now on for all public pages.

## Audit and critique of the current page (Impeccable 4.13.16)

Design health 17/28, technical audit 12/20. 26 findings: 0 P0, 8 P1, 12 P2, 6 P3. Full table is in `.impeccable/critique/`.

Add to the build (beyond the decisions above):

- Names and roles wrap to two lines.
- Members are a list with headings; no `aria-label` that hides the role.
- Empty groups are hidden. A Member with no Committee must not disappear.

Decided after the audit:

- Hide the mascot on `/team`; the page ends with its own join block.
- The time and visitors strip shows on the home page only, on no other page (changed during the build; first decided for `/team` only).
- Do not start building or claim tickets until the supervisor says so.

The member page stays as it is; its redesign is a later ticket (no committee shown, large logo, one line of text).

## Open for review: card corners (Hala)

The Member card on `/team` has square corners today. Open
[`prototypes/team-card-corners.html`](prototypes/team-card-corners.html) from a
checkout of this branch and pick one:

| Option           | Corners                                        |
| ---------------- | ---------------------------------------------- |
| B 24, B 18, B 12 | two opposite corners, at that radius in pixels |
| D                | all four corners, 18 px                        |

B rounds the top left and bottom right in Arabic, and mirrors in English. It
uses `border-start-end-radius` and `border-end-start-radius`.

Once chosen, apply it to `.team-card` in `src/components/club/team-page.css` and
delete the prototype.
