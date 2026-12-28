import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { close, load, render } from "./helpers/render.mjs";

after(close);

const { SettingsEditor } = await load("/src/components/club/admin/SettingsEditor.tsx");
const stored = { email: "club@example.test", github: "https://github.com/example" };
const props = { initial: stored, onSave: async () => {}, onDirtyChange: () => {} };
const form = (options) => render(h(SettingsEditor, props), { lang: "en", ...options });

test("no settings form, so nothing to save, while settings are loading", async () => {
  const html = await form({ settingsLoaded: false, loading: true });
  assert.match(html, /role="status"/);
  assert.doesNotMatch(html, /<form|type="submit"/);
});

test("a failed load is shown and cannot be saved", async () => {
  const html = await form({ settingsLoaded: false, error: true });
  assert.match(html, /role="alert"/);
  assert.doesNotMatch(html, /<form|type="submit"/);
});

test("the form shows the loaded values, and a failed refresh keeps it", async () => {
  const html = await form({ settings: stored, error: true });
  assert.match(html, /value="club@example.test"/);
  assert.match(html, /value="https:\/\/github.com\/example"/);
});

test("the form submits only the fields it shows", async (t) => {
  let submit;
  let saved;
  const Probe = () => {
    const element = SettingsEditor({ ...props, onSave: async (value) => (saved = value) });
    submit = element.props.onSubmit;
    return null;
  };
  await render(h(Probe), { settings: stored });
  const real = globalThis.FormData;
  globalThis.FormData = class extends Map {
    constructor() {
      super([["email", "new@example.test"]]);
    }
  };
  t.after(() => (globalThis.FormData = real));
  await submit({ preventDefault() {}, currentTarget: {} });
  assert.deepEqual(saved, { email: "new@example.test" });
});

test("a save leaves switches and hidden text changed by someone else alone", async (t) => {
  const row = { id: "public", registration_open: true, team_visible: false, vision: "kept" };
  const real = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    Object.assign(row, JSON.parse(init.body));
    return new Response(null, { status: 201 });
  };
  t.after(() => (globalThis.fetch = real));
  const { saveSettings } = await load("/src/lib/club/supabase.ts");
  await saveSettings({ email: "new@example.test", github: "" });
  assert.deepEqual(row, {
    id: "public",
    registration_open: true,
    team_visible: false,
    vision: "kept",
    email: "new@example.test",
    github: "",
  });
});
