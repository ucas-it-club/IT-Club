import assert from "node:assert/strict";
import { createElement as h } from "react";
import { after, test } from "node:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { close, load, render, text } from "./helpers/render.mjs";

after(close);

test("the board shows each response under its questions, and accepted applications can join", async () => {
  const { ResponsesWorkspace } = await load("/src/components/club/admin/ResponsesWorkspace.tsx");
  const { responseFormsKey, formResponsesKey } = await load("/src/lib/club/admin-queries.ts");
  const queryClient = new QueryClient();
  queryClient.setQueryData(responseFormsKey, [
    {
      id: "f",
      kind: "join",
      title: "طلب انضمام",
      title_en: "Join us",
      questions: [{ id: "n", kind: "short_text", label: "الاسم", label_en: "Full name" }],
    },
  ]);
  const response = (id, name, status) => ({
    id,
    answers: { n: name },
    status,
    is_read: false,
    created_at: "2026-12-10T12:00:00Z",
  });
  queryClient.setQueryData(formResponsesKey("f"), [
    response("1", "Sara Ahmad", "accepted"),
    response("2", "Omar Ali", "new"),
  ]);

  const page = text(
    await render(
      h(
        QueryClientProvider,
        { client: queryClient },
        h(ResponsesWorkspace, { ar: false, role: "super_admin" }),
      ),
      { lang: "en" },
    ),
  );
  queryClient.clear();

  for (const part of ["Full name", "Sara Ahmad", "Omar Ali", "2 of 2 responses", "Download CSV"])
    assert.ok(page.replaceAll("<!-- -->", "").includes(part), part);
  assert.equal(page.match(/Add as member/g).length, 1);
});

test("accepting an existing member's application shows what stays stored", async () => {
  const { AcceptForm } = await load("/src/components/club/admin/ResponsesWorkspace.tsx");
  const { joinQuestionId } = await load("/src/lib/club/join-form.ts");
  const questions = [
    { id: joinQuestionId("studentId"), kind: "student_id", label: "الرقم", label_en: "Student ID" },
    { id: joinQuestionId("major"), kind: "multiple_choice", label: "التخصص", label_en: "Major" },
    { id: joinQuestionId("committee"), kind: "multiple_choice", label: "اللجنة", label_en: "C" },
  ];
  const page = text(
    await render(
      h(
        QueryClientProvider,
        { client: new QueryClient() },
        h(AcceptForm, {
          form: { id: "f", kind: "join", questions },
          response: {
            id: "1",
            status: "new",
            answers: {
              [questions[0].id]: "120230001",
              [questions[1].id]: "Web",
              [questions[2].id]: "activities",
            },
          },
          ar: false,
          role: "super_admin",
          state: {
            members: [
              {
                id: "m",
                student_id: "120230001",
                major: "Multimedia",
                committee: "media",
                member_status: "active",
                is_founder: false,
              },
            ],
            private: [],
            roles: [{ member_id: "m", committee: "media", position: "member" }],
            skills: [],
            levels: [],
          },
          onDone: () => {},
        }),
      ),
      { lang: "en" },
    ),
  );
  for (const part of ["Stored values are kept", "Multimedia", "application: Web", "committee :"])
    assert.ok(page.replaceAll("<!-- -->", "").includes(part), part);
  assert.ok(!page.includes("This changes the existing member"));
  assert.ok(!page.includes("Accept and update member"));
});
