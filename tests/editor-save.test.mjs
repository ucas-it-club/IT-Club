import { after, test } from "node:test";
import assert from "node:assert/strict";
import { QueryClient } from "@tanstack/react-query";
import { load, close } from "./helpers/render.mjs";
after(close);
const editor = (name) => load("/src/components/club/admin/" + name + ".ts");
function fixture(values = {}) {
  const calls = [];
  const input = {
    ar: false,
    values,
    value: {
      title: "Workshop",
      title_en: "Workshop",
      description: "Text",
      description_en: "Text",
      images: ["cover"],
    },
    queryClient: new QueryClient(),
    persist: async (value) => {
      calls.push(["save", value]);
      return "id";
    },
  };
  return { input, calls };
}
test("members enforce committee and graduation rules before writing", async () => {
  const { saveMember } = await editor("member-save");
  const { input, calls } = fixture({ graduationYear: "1999" });
  assert.match(await saveMember(input, "events_editor", "media"), /cannot manage/);
  assert.match(await saveMember(input, "editor", "media"), /graduation/);
  assert.deepEqual(calls, []);
});
test("member save separates skills and private fields from public data", async () => {
  const { saveMember } = await editor("member-save");
  const { input, calls } = fixture({
    role: "Lead",
    role_en: "Lead",
    software: " VS Code ",
    whatsapp: " 123 ",
    githubUrl: "https://github.com/example",
  });
  await saveMember(input, "super_admin", "media", {
    saveMemberPrivate: async (id, v) => calls.push(["private", id, v]),
    saveMemberSkills: async (id, v) => calls.push(["skills", id, v]),
  });
  assert.equal(calls[0][1].committee, "media");
  assert.equal(calls[0][1].whatsapp, undefined);
  assert.equal(calls[0][1].software, undefined);
  assert.deepEqual(calls[0][1].images, ["cover"]);
  assert.equal(calls[1][2].whatsapp, "123");
  assert.equal(calls[2][2].software, "VS Code");
  input.queryClient.clear();
});
test("member save reports a rejected record", async () => {
  const { saveMember } = await editor("member-save");
  const { input } = fixture();
  input.persist = async () => {
    throw new Error("club_members_data_check");
  };
  assert.match(await saveMember(input, "editor", "media"), /database rejected member/);
});
test("partner save validates the website and preserves bilingual partnership types", async () => {
  const { savePartner } = await editor("partner-save");
  const { input, calls } = fixture({
    websiteUrl: "http://example.com",
    partnershipType: "شريك",
    partnershipType_en: "Partner",
  });
  assert.match(await savePartner(input), /HTTPS/);
  assert.equal(calls.length, 0);
  input.values.websiteUrl = " https://example.com ";
  await savePartner(input);
  assert.equal(calls[0][1].websiteUrl, "https://example.com");
  assert.equal(calls[0][1].partnershipType, "شريك");
  assert.equal(calls[0][1].partnershipType_en, "Partner");
});
test("event save requires loaded people and only creates sheets for authorized upcoming registrations", async () => {
  const { saveEvent } = await editor("event-save");
  for (const manageEventSheets of [true, false]) {
    const { input, calls } = fixture({
      date: "2099-05-10",
      durationHours: "1.5",
      eventTime: "14:30",
      eventType: "ورشة",
      eventType_en: "Workshop",
    });
    const options = {
      status: "upcoming",
      eventRegistration: { enabled: true },
      peopleState: "loading",
      peopleRows: [],
      partnerIds: ["partner"],
      manageEventSheets,
    };
    const api = {
      saveEventPeople: async (...args) => calls.push(["people", ...args]),
      saveEventPartners: async (...args) => calls.push(["partners", ...args]),
      ensureEventSheet: async (...args) => calls.push(["sheet", ...args]),
    };
    assert.match(await saveEvent(input, options, api), /not loaded/);
    assert.equal(calls.length, 0);
    options.peopleState = "ready";
    await saveEvent(input, options, api);
    assert.equal(calls[0][1].durationMinutes, 90);
    assert.deepEqual(calls[1], ["people", "id", []]);
    assert.deepEqual(calls[2], ["partners", "id", ["partner"]]);
    assert.equal(
      calls.some(([key]) => key === "sheet"),
      manageEventSheets,
    );
  }
});
test("committee roles preserve member restrictions and cannot write private fields", async () => {
  const { saveMember } = await editor("member-save");
  for (const [role, committee, allowed] of [
    ["editor", "administrative", true],
    ["events_editor", "activities", true],
    ["events_editor", "administrative", false],
    ["communications_editor", "media", true],
    ["communications_editor", "relations", true],
    ["communications_editor", "activities", false],
    ["media_editor", "media", false],
    ["partnerships_editor", "relations", false],
    ["", "activities", false],
  ]) {
    const { input, calls } = fixture({ whatsapp: "private" });
    const message = await saveMember(input, role, committee, {
      saveMemberPrivate: async () => assert.fail("private write"),
    });
    assert.equal(calls.length, Number(allowed), role + " " + committee);
    if (!allowed) assert.match(message, /cannot manage/);
    input.queryClient.clear();
  }
});
test("event contributions are checked before writing and sheet creation skips past or closed events", async () => {
  const { saveEvent } = await editor("event-save");
  for (const [status, enabled] of [
    ["past", true],
    ["upcoming", false],
  ]) {
    const { input, calls } = fixture({
      eventTime: "10:15",
      durationHours: "2",
      eventType: "ورشة",
      eventType_en: "Workshop",
    });
    const options = {
      status,
      eventRegistration: { enabled },
      peopleState: "ready",
      peopleRows: [{ key: 1, name: "Speaker", role: "presenter" }],
      partnerIds: [],
      manageEventSheets: true,
    };
    const api = {
      saveEventPeople: async (id, people) => calls.push(people),
      saveEventPartners: async () => {},
      ensureEventSheet: async () => assert.fail("unexpected sheet"),
    };
    assert.match(await saveEvent(input, options, api), /bio/);
    assert.equal(calls.length, 0);
    options.peopleRows[0].bio = "A short bio";
    options.peopleRows.push({ key: 2, name: "Organizer", role: "organizer", memberId: "member" });
    await saveEvent(input, options, api);
    assert.deepEqual(
      calls[1].map((person) => person.role),
      ["presenter", "organizer"],
    );
    assert.equal(calls[1][0].key, undefined);
  }
});
