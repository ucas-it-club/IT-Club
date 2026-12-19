import assert from "node:assert/strict";
import { after, test } from "node:test";
import { club, close, hrefs, renderPage, text } from "./helpers/render.mjs";

after(close);

const member = (id, rest) => ({ id, title: `عضو ${id}`, title_en: `Person ${id}`, ...rest });
const members = [
  member("sara", {
    slug: "sara-ahmad",
    committee: "administrative",
    role: "نائبة الرئيس",
    role_en: "Vice President",
  }),
  member("omar", { committee: "media", role: "عضو لجنة العلاقات العامة", gender: "female" }),
  member("lina", { committee: "media", profileEnabled: false }),
  member("gone", { committee: "relations", showOnTeam: false }),
];

const main = (markup) => markup.match(/<main[\s\S]*<\/main>/)[0];
const tags = (markup, tag) =>
  [...markup.matchAll(new RegExp(`<${tag}[\\s>][\\s\\S]*?</${tag}>`, "g"))].map(([found]) =>
    text(found).replace(/\s+/g, " ").trim(),
  );
const page = async (url = "/en/team", settings = {}, list = members) =>
  renderPage(url, club({ members: list }, settings));

test("the Team page has one heading, a section per group and a strip that jumps to each", async () => {
  const markup = main(await page());

  assert.deepEqual(tags(markup, "h1"), ["Team"]);
  assert.deepEqual(tags(markup, "h2").slice(0, 2), ["Board", "Media"]);
  assert.deepEqual(tags(markup, "nav"), ["Board 1 Media 2"]);
  assert.deepEqual(
    hrefs(markup).filter((href) => href.startsWith("#")),
    ["#board", "#media"],
  );
  assert.match(markup, /<section[^>]*id="media"/);
  assert.doesNotMatch(markup, /role="tab"|Male students|Person gone|Public relations/);
});

test("the Board keeps its typed role and a Committee Member is labelled by the Committee", async () => {
  const content = text(main(await page()));

  assert.match(content, /Vice President/);
  assert.match(content, /Media committee/);
  assert.doesNotMatch(text(main(await page("/team"))), /عضو لجنة العلاقات العامة/);
});

test("a Member tile is one link to the profile, named by what it shows", async () => {
  const markup = main(await page());
  const profiles = hrefs(markup).filter((href) => href.startsWith("/en/team/"));

  assert.deepEqual(profiles, ["/en/team/sara-ahmad", "/en/team/omar"]);
  assert.deepEqual(tags(markup, "h3"), ["Person sara", "Person omar", "Person lina"]);
  assert.doesNotMatch(markup, /aria-label="View /);
  assert.equal(text(markup).match(/open profile/g).length, 2);
  assert.match(text(markup), /Profile unavailable/);
});

test("a Member without a slug is linked by id, in Arabic without the language prefix", async () => {
  const links = hrefs(main(await page("/team")));

  assert.ok(links.includes("/team/sara-ahmad"));
  assert.ok(links.includes("/team/omar"));
});

test("a Member without a photo gets a person placeholder, a Member with one gets the photo", async () => {
  const list = [
    member("none", { committee: "media" }),
    member("photo", { committee: "media", images: ["https://example.com/p.jpg"] }),
  ];
  const markup = main(await page("/en/team", {}, list));

  assert.equal(markup.match(/class="team-silhouette"/g).length, 1);
  assert.match(markup, /src="https:\/\/example.com\/p.jpg"/);
});

test("the page ends by inviting the visitor to join while applications are open", async () => {
  const open = main(await page("/en/team", { registrationOpen: true }));
  const closed = main(
    await page("/en/team", { registrationOpen: false, instagram: "https://instagram.com/club" }),
  );

  assert.ok(hrefs(open).includes("/en/join"));
  assert.match(text(open), /Applications are open/);
  assert.ok(!hrefs(closed).includes("/en/join"));
  assert.ok(hrefs(closed).includes("https://instagram.com/club"));
  assert.match(text(closed), /Applications are closed/);
});

test("the Team page has no join mascot, which other pages keep", async () => {
  const settings = { registrationOpen: true };

  assert.doesNotMatch(await page("/team", settings), /club-join-bubble/);
  assert.match(await page("/about", settings), /club-join-bubble/);
});

test("Arabic counts agree with their number", async () => {
  const many = Array.from({ length: 11 }, (_, i) => member(`m${i}`, { committee: "media" }));
  const content = async (list) => text(main(await page("/team", {}, list)));

  assert.match(await content(many), /11 عضوًا/);
  assert.match(await content(many.slice(0, 3)), /3 أعضاء/);
  assert.match(await content(many.slice(0, 1)), /عضو واحد/);
});

test("a Team page with no one to show says so", async () => {
  const content = text(main(await page("/en/team", {}, [])));

  assert.match(content, /No content has been published here yet/);
});

test("the About page counts a founder under the Board, as the Team page does", async () => {
  const list = [
    member("founder", { committee: "media", isFounder: true }),
    member("designer", { committee: "media" }),
  ];
  const content = text(main(await page("/en/about", {}, list))).replace(/\s+/g, " ");

  assert.match(content, /Media[^0-9]*\b1 member\b/);
});
