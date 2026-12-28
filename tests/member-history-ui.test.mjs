import assert from "node:assert/strict";
import { after, test } from "node:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { club, close, load, render, renderPage, text } from "./helpers/render.mjs";

after(close);

const omar = { id: "omar", title: "عمر", title_en: "Omar", committee: "media" };

test("the Team page uses the edited Committee names and names a deputy by position", async () => {
  const members = [omar, { ...omar, id: "lina", role: "نائب", role_en: "Press committee deputy" }];
  const loaded = {
    ...club({ members }),
    committees: [["media", "الصحافة", "Press"]],
  };
  const page = text(await renderPage("/en/team", loaded));

  assert.match(page, /Press committee deputy/);
  assert.match(page, /Omar\s+Press committee/);
});

async function editorFor(role, item, rows) {
  const { createElement: h } = await import("react");
  const { MemberEditor } = await load("/src/components/club/admin/MemberEditor.tsx");
  const { memberHistoryKey } = await load("/src/lib/club/member-history.ts");
  const client = new QueryClient();
  if (item) client.setQueryData(memberHistoryKey(item.id), rows);
  const markup = await render(
    h(QueryClientProvider, { client }, h(MemberEditor, { memberRole: role, item, onSaved() {} })),
    { lang: "en" },
  );
  client.clear();
  return markup;
}
const row = (id, position, extra = {}) => ({
  id,
  member_id: "omar",
  kind: "role",
  committee: "media",
  position,
  from_date: "2026-01-01",
  to_date: null,
  ...extra,
});

test("the editor offers only the history actions the admin's role can carry out", async () => {
  const actions = async (role, position) =>
    [...(await editorFor(role, omar, [row("r", position)])).matchAll(/aria-label="(Edit|End) /g)]
      .map(([, action]) => action)
      .join();

  assert.equal(await actions("super_admin", "member"), "Edit,End");
  assert.equal(await actions("communications_editor", "member"), "Edit");
  assert.equal(await actions("communications_editor", "head"), "");
});

test("a new member picks a Committee, a saved member gets the history instead", async () => {
  const saved = text(await editorFor("super_admin", omar, []));
  const fresh = text(await editorFor("super_admin", null, []));

  assert.match(saved, /Committee, position and Development team/);
  assert.doesNotMatch(fresh, /Committee, position and Development team/);
  assert.match(fresh, /Committee/);
});

test("the editor shows the card title the history rows last saved", async () => {
  const { createElement: h } = await import("react");
  const { MemberEditor } = await load("/src/components/club/admin/MemberEditor.tsx");
  const item = { ...omar, role_en: "Old title" };
  const data = club({ members: [{ ...omar, role_en: "Media committee deputy" }] }).data;
  const client = new QueryClient();
  const markup = await render(
    h(QueryClientProvider, { client }, h(MemberEditor, { memberRole: "super_admin", item })),
    { lang: "en", data },
  );
  client.clear();
  assert.match(markup, /value="Media committee deputy"/);
  assert.doesNotMatch(markup, /Old title/);
});

test("updating a member never writes the Committee, and the title only when retyped", async () => {
  const { memberData } = await load("/src/components/club/admin/member-save.ts");
  const { saveContent } = await load("/src/lib/club/supabase.ts");
  const original = { ...omar, role: "رئيس النادي", role_en: "Club president" };
  const bodies = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    return Response.json({ id: "omar" });
  };
  const save = async (values) => {
    const { data } = memberData({ ar: false, values, committee: "media", original });
    await saveContent(
      "members",
      {
        title: "عمر",
        title_en: "Omar",
        description: "وصف",
        description_en: "About",
        images: [],
        ...data,
      },
      "omar",
    );
    return bodies.at(-1);
  };

  try {
    const same = await save({ role: original.role, role_en: original.role_en });
    for (const column of ["committee", "is_founder", "role", "role_en"])
      assert.ok(!(column in same), column);
    const retyped = await save({ role: original.role, role_en: "Founder" });
    assert.equal(retyped.role_en, "Founder");
    assert.ok(!("committee" in retyped));
  } finally {
    globalThis.fetch = realFetch;
  }
});
