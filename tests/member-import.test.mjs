import assert from "node:assert/strict";
import { test } from "node:test";
import { checkImport, parseMemberCsv } from "../src/lib/club/member-import.ts";

// Issue #55: bulk member import. Parsing and the preview checks run before anything is saved.
const header = "name_ar,name_en,committee,role_ar,role_en,email,whatsapp,student_id";
const anyCommittee = { existing: [], canManage: () => true, whatsapp: true };

test("parses an Excel CSV with a BOM, padded headers and Arabic text", () => {
  const { records, missing } = parseMemberCsv(
    `﻿ Name_AR , name_en,committee,role_ar,role_en,email,whatsapp,student_id\r\n` +
      `أحمد علي,Ahmad Ali,media,مصمم,Designer,a@example.org,+970 599 000 000,120230001\r\n\r\n`,
  );
  assert.deepEqual(missing, []);
  assert.deepEqual(records, [
    {
      name_ar: "أحمد علي",
      name_en: "Ahmad Ali",
      committee: "media",
      role_ar: "مصمم",
      role_en: "Designer",
      email: "a@example.org",
      whatsapp: "+970 599 000 000",
      student_id: "120230001",
    },
  ]);
});

test("reports the required headers a file lacks", () => {
  assert.deepEqual(parseMemberCsv("name_en,email\nAhmad,a@example.org").missing, [
    "name_ar",
    "committee",
  ]);
});

test("a valid row becomes a member with its committee key, and labels are accepted", () => {
  const { records } = parseMemberCsv(
    `${header}\nسارة,Sara,العلاقات العامة,,,S@Example.org,,220240002\nمنى,Mona,Activities,,,,,`,
  );
  const [sara, mona] = checkImport(records, anyCommittee);
  assert.deepEqual(sara, {
    line: 2,
    errors: [],
    member: {
      title: "سارة",
      title_en: "Sara",
      committee: "relations",
      role: "",
      role_en: "",
      email: "S@Example.org",
      whatsapp: "",
      student_id: "220240002",
    },
  });
  assert.equal(mona.member.committee, "activities");
  assert.deepEqual(mona.errors, []);
});

test("flags bad names, student IDs, emails, WhatsApp numbers and committees", () => {
  const { records } = parseMemberCsv(
    `${header}\n` +
      `أ,A,media,,,,,\n` +
      `أحمد,Ahmad,sports,,,not-an-email,12ab,320230001\n` +
      `أحمد,Ahmad,media,,,a@b,,12023000`,
  );
  const [names, many, short] = checkImport(records, anyCommittee).map((row) => row.errors);
  assert.deepEqual(names, ["name_ar", "name_en"]);
  assert.deepEqual(many, ["committee", "email", "whatsapp", "student_id"]);
  assert.deepEqual(short, ["email", "student_id"]);
});

test("flags committees this admin cannot manage", () => {
  const { records } = parseMemberCsv(`${header}\nأحمد,Ahmad,media,,,,,\nمنى,Mona,activities,,,,,`);
  const rows = checkImport(records, {
    ...anyCommittee,
    canManage: (committee) => committee === "activities",
  });
  assert.deepEqual(
    rows.map((row) => row.errors),
    [["committee_access"], []],
  );
});

test("flags duplicates within the file and against existing members", () => {
  const { records } = parseMemberCsv(
    `${header}\n` +
      `أحمد,Ahmad,media,,,a@example.org,,120230001\n` +
      `أحمد,Ahmad,media,,,A@EXAMPLE.org ,,120230002\n` +
      `سارة,Sara,media,,,s@example.org,,120230001\n` +
      `منى,Mona,media,,,old@example.org,,\n` +
      `ريم,Reem,media,,,,,120200009`,
  );
  const rows = checkImport(records, {
    ...anyCommittee,
    existing: [{ email: "Old@Example.org", student_id: null }, { student_id: "120200009" }],
  });
  assert.deepEqual(
    rows.map((row) => row.errors),
    [[], ["duplicate_file"], ["duplicate_file"], ["duplicate_existing"], ["duplicate_existing"]],
  );
});

test("without WhatsApp access the column is dropped, not checked", () => {
  const { records } = parseMemberCsv(`${header}\nأحمد,Ahmad,media,,,,bad,`);
  const [row] = checkImport(records, { ...anyCommittee, whatsapp: false });
  assert.deepEqual(row.errors, []);
  assert.equal(row.member.whatsapp, "");
});

test("a single role column is the Arabic role", () => {
  const { records } = parseMemberCsv("name_ar,name_en,committee,role\nأحمد,Ahmad,media,مصمم");
  assert.equal(checkImport(records, anyCommittee)[0].member.role, "مصمم");
});

test("a row with errors does not make a later row a duplicate", () => {
  const { records } = parseMemberCsv(
    `${header}\nأ,Ahmad,media,,,a@example.org,,120230001\nأحمد,Ahmad,media,,,a@example.org,,120230001`,
  );
  assert.deepEqual(
    checkImport(records, anyCommittee).map((row) => row.errors),
    [["name_ar"], []],
  );
});
