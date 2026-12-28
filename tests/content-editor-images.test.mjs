import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement as h } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { close, load, render, text } from "./helpers/render.mjs";

after(close);

for (const kind of ["news", "events"])
  test(`the ${kind} editor takes uploaded images, not Drive links`, async () => {
    const Editor =
      kind === "news"
        ? (await load("/src/components/club/admin/NewsEditor.tsx")).NewsEditor
        : (await load("/src/components/club/admin/ContentEditor.tsx")).ContentEditor;
    const markup = await render(
      h(
        QueryClientProvider,
        { client: new QueryClient() },
        h(Editor, { kind, item: null, onDirtyChange() {}, onCancel() {}, onSaved() {} }),
      ),
      { lang: "en" },
    );

    assert.match(markup, /type="file"/);
    assert.match(text(markup), /Choose from media library/);
    assert.doesNotMatch(markup, /drive/i);
  });
