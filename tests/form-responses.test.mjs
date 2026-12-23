import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filterResponses,
  memberFromAnswers,
  noFilters,
  responsesCsv,
  sortResponses,
  summarize,
} from "../src/lib/club/form-responses.ts";

const q = (id, kind, label, options) => ({ id, kind, label, options });
const questions = [
  q("n", "short_text", "Name"),
  q("c", "multiple_choice", "Committee", ["الإعلام", "الأنشطة"]),
  q("s", "checkboxes", "Skills", ["design", "video", "code"]),
  q("i", "student_id", "ID"),
  q("d", "date", "Born"),
  q("a", "number", "Age"),
  q("p", "phone", "Phone"),
  q("e", "email", "Email"),
];
const row = (id, answers, extra = {}) => ({
  id,
  answers,
  created_at: "2026-12-10T12:00:00Z",
  status: "new",
  is_read: false,
  ...extra,
});
const rows = [
  row("1", {
    n: "أحمد سالم",
    c: "الإعلام",
    s: ["design", "video"],
    i: "120230001",
    d: "2004-05-01",
    a: 21,
  }),
  row(
    "2",
    { n: "Sara", c: "الأنشطة", s: ["video"], i: "220240002", d: "2006-01-09", a: 9 },
    { status: "accepted", is_read: true, created_at: "2026-12-20T12:00:00Z" },
  ),
  row("3", { n: "Omar", c: "retired option" }),
];
const ids = (list) => list.map((r) => r.id).join("");
const filtered = (change) => ids(filterResponses(rows, questions, { ...noFilters, ...change }));

test("search, status, read, submission dates and question filters all apply together", () => {
  assert.equal(filtered({}), "123");
  assert.equal(filtered({ search: "احمد" }), "1", "Arabic search ignores hamza");
  assert.equal(filtered({ status: "accepted" }), "2");
  assert.equal(filtered({ read: "unread" }), "13");
  assert.equal(filtered({ from: "2026-12-15" }), "2");
  assert.equal(filtered({ to: "2026-12-15" }), "13");
  assert.equal(filtered({ answers: { c: { value: "الأنشطة" } } }), "2");
  assert.equal(filtered({ answers: { s: { value: "video" } } }), "12");
  assert.equal(filtered({ answers: { n: { value: "sar" } } }), "2");
  assert.equal(filtered({ answers: { d: { from: "2005-01-01" } } }), "2");
  assert.equal(filtered({ answers: { d: { to: "2005-01-01" } } }), "1");
  assert.equal(filtered({ answers: { i: { gender: "2" } } }), "2");
  assert.equal(filtered({ answers: { i: { year: "2023" } } }), "1");
  assert.equal(filtered({ search: "video", answers: { i: { year: "2023" } } }), "1");
  assert.equal(filtered({ status: "accepted", answers: { i: { year: "2023" } } }), "");
});

test("sorting compares numbers as numbers and keeps blanks last both ways", () => {
  assert.equal(ids(sortResponses(rows, { key: "a", desc: false })), "213");
  assert.equal(ids(sortResponses(rows, { key: "a", desc: true })), "123");
  assert.equal(ids(sortResponses(rows, { key: "submitted", desc: true }))[0], "2");
});

test("decimals and negatives sort by value", () => {
  const list = [
    ["a", 3.5],
    ["b", 3.25],
    ["c", -5],
    ["d", -10],
  ].map(([id, a]) => row(id, { a }));
  assert.equal(ids(sortResponses(list, { key: "a", desc: false })), "dcba");
  assert.deepEqual(
    summarize(questions[5], list).counts.map(([v]) => v),
    ["-10", "-5", "3.25", "3.5"],
  );
});

test("CSV leaves signed numbers alone and escapes sums", () => {
  const list = ["-5", "-3.5", "-1+cmd"].map((n) => row(n, { n }));
  const lines = responsesCsv(list, [["Name", "n"]])
    .split("\r\n")
    .slice(1);
  assert.deepEqual(lines, ["-5", "-3.5", `"'-1+cmd"`]);
});

test("the summary counts every option, unpicked and retired ones included", () => {
  assert.deepEqual(summarize(questions[1], rows), {
    answered: 3,
    counts: [
      ["الإعلام", 1],
      ["الأنشطة", 1],
      ["retired option", 1],
    ],
  });
  assert.deepEqual(summarize(questions[2], rows), {
    answered: 2,
    counts: [
      ["design", 1],
      ["video", 2],
      ["code", 0],
    ],
  });
  assert.deepEqual(summarize(questions[0], rows).texts, ["أحمد سالم", "Sara", "Omar"]);
  assert.deepEqual(summarize(questions[3], rows).counts, [
    ["2023", 1],
    ["2024", 1],
  ]);
});

test("CSV holds the given rows and columns, defuses formulas and keeps phone numbers", () => {
  const csv = responsesCsv(
    [row("1", { n: "=HYPERLINK(1)", p: "+970599123456", s: ["design", "video"] })],
    [questions[0], questions[6], questions[2]].map((x) => [x.label, x.id]),
  );
  assert.equal(csv.charCodeAt(0), 0xfeff, "Excel needs the mark to read Arabic");
  const [head, line] = csv.slice(1).split("\r\n");
  assert.equal(head, "Name,Phone,Skills");
  assert.equal(line, `"'=HYPERLINK(1)",+970599123456,design; video`);
});

test("a member is pre-filled from what the question kinds and options identify", () => {
  assert.deepEqual(
    memberFromAnswers(questions, {
      n: "Sara",
      c: "الأنشطة",
      i: "220240002",
      p: "+970599123456",
      e: "sara@example.com",
    }),
    {
      student_id: "220240002",
      whatsapp: "+970599123456",
      email: "sara@example.com",
      committee: "activities",
    },
  );
  assert.deepEqual(memberFromAnswers(questions, {}), {
    student_id: "",
    whatsapp: "",
    email: "",
    committee: "",
  });
});
