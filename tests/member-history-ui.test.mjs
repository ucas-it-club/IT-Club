import assert from "node:assert/strict";
import { after, test } from "node:test";
import { club, close, load, renderPage, text } from "./helpers/render.mjs";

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
