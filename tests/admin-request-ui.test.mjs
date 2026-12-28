import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { close, load } from "./helpers/render.mjs";

after(close);
function renderWithClient(element) {
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client: new QueryClient() }, element),
  );
}

test("request reason counts Unicode characters after trimming", async () => {
  const { validAccessReason } = await load("/src/lib/club/admin-access.ts");
  assert.equal(validAccessReason(" نائب لجنة "), false);
  assert.equal(validAccessReason("نائب لجنة الفعاليات"), true);
  assert.equal(validAccessReason("12345678😀"), false);
  assert.equal(validAccessReason("1234567890"), true);
});

test("applicant form protects identity and role fields", async () => {
  const { AccessForm } = await load("/src/components/club/admin/AccessRequests.tsx");

  for (const ar of [true, false]) {
    const html = renderToStaticMarkup(
      createElement(AccessForm, {
        ar,
        email: "test@example.org",
      }),
    );

    assert.match(html, /test@example.org/);
    assert.doesNotMatch(html, /name="(email|role|user_id|applicant_id)"/);
    assert.match(html, /value="communications"/);
    assert.match(html, /name="phone"/);
    assert.match(html, /name="reason"/);
    assert.match(html, ar ? /10 أحرف على الأقل/ : /At least 10 characters/);
    assert.match(html, ar ? /إرسال الطلب/ : /Submit request/);
  }
});

test("owner request panel supports Arabic and English", async () => {
  const { OwnerRequests } = await load("/src/components/club/admin/AccessRequests.tsx");

  for (const ar of [true, false]) {
    const html = renderWithClient(createElement(OwnerRequests, { ar }));

    assert.match(html, ar ? /طلبات صلاحيات الإدارة/ : /Admin access requests/);
  }
});

test("owner actions remain hidden until the current account is verified", async () => {
  const { AdminUsersEditor } = await load("/src/components/club/admin/AdminUsersEditor.tsx");
  for (const ar of [true, false]) {
    const html = renderWithClient(
      createElement(AdminUsersEditor, {
        ar,
        currentUserId: "admin",
        onLoadError: () => {},
        run: async () => {},
      }),
    );
    assert.match(html, ar ? /جارٍ التحقق من حساب المالك/ : /Checking owner access/);
    assert.doesNotMatch(html, /طلبات صلاحيات الإدارة|Admin access requests/);
  }
});
