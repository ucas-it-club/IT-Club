import { after, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import {
  QueryClient,
  QueryObserver,
  environmentManager,
  focusManager,
} from "@tanstack/react-query";
import { load, close } from "./helpers/render.mjs";

after(close);

test("club screens no longer use event listeners or manual polling for data", () => {
  for (const file of [
    "lib/club/supabase.ts",
    "lib/club/achievements.ts",
    ...[
      "AdminPanel",
      "MediaLibrary",
      "ClubProvider",
      "RegistrationAdmin",
      "admin/NewsWorkspace",
      "admin/AdminUsersEditor",
      "admin/AccessRequests",
    ].map((name) => "components/club/" + name + ".tsx"),
  ]) {
    assert.doesNotMatch(
      readFileSync("src/" + file, "utf8"),
      /watchQuery|club-data-changed|setInterval\(/,
      file,
    );
  }
  assert.equal(existsSync("src/lib/club/query-keys.ts"), false);
});

test("a save refetches the active list and leaves unrelated data alone", async () => {
  const { refreshClub, adminPolling, newsKey } = await load("/src/lib/club/admin-queries.ts");
  const client = new QueryClient();
  const key = [...newsKey, "user"];
  client.setQueryData(key, ["old"]);
  client.setQueryData(["other"], 1);
  const observer = new QueryObserver(client, {
    ...adminPolling,
    queryKey: key,
    staleTime: Infinity,
    queryFn: async () => ["saved"],
  });
  const unsubscribe = observer.subscribe(() => {});
  try {
    await refreshClub(client, [newsKey]);
    assert.deepEqual(client.getQueryData(key), ["saved"]);
    assert.equal(client.getQueryState(["other"]).isInvalidated, false);
    assert.equal(adminPolling.refetchInterval, 60000);
    assert.equal(adminPolling.refetchIntervalInBackground, false);
    assert.equal(adminPolling.refetchOnWindowFocus, "always");
  } finally {
    unsubscribe();
    client.clear();
  }
});
test("a hidden tab skips polling and refetches on return", async (t) => {
  const { adminPolling } = await load("/src/lib/club/admin-queries.ts");
  t.mock.timers.enable({ apis: ["setInterval"] });
  environmentManager.setIsServer(() => false);
  focusManager.setFocused(true);
  const client = new QueryClient();
  client.mount();
  let calls = 0;
  const observer = new QueryObserver(client, {
    ...adminPolling,
    queryKey: ["test"],
    queryFn: async () => ++calls,
  });
  const unsubscribe = observer.subscribe(() => {});
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  try {
    await flush();
    assert.equal(calls, 1);
    t.mock.timers.tick(60000);
    await flush();
    assert.equal(calls, 2);
    focusManager.setFocused(false);
    t.mock.timers.tick(120000);
    await flush();
    assert.equal(calls, 2);
    focusManager.setFocused(true);
    await flush();
    assert.equal(calls, 3);
  } finally {
    unsubscribe();
    client.unmount();
    client.clear();
    focusManager.setFocused(undefined);
    environmentManager.setIsServer(() => true);
  }
});
test("changing accounts clears admin data but preserves the public cache", async () => {
  const { clearAdminData, newsKey, requestsKey } = await load("/src/lib/club/admin-queries.ts");
  const { clubPublicKey } = await load("/src/lib/club/public-api.ts");
  const client = new QueryClient();
  const keys = [
    [...newsKey, "user"],
    requestsKey,
    ["club-admin", "role", "user"],
    ["member-private", "member"],
  ];
  for (const key of [...keys, clubPublicKey]) client.setQueryData(key, 1);
  clearAdminData(client);
  for (const key of keys) assert.equal(client.getQueryData(key), undefined);
  assert.equal(client.getQueryData(clubPublicKey), 1);
  client.clear();
});
