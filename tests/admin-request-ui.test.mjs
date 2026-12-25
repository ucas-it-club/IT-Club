import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { close, load } from "./helpers/render.mjs";

after(close);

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
    assert.match(html, ar ? /إرسال الطلب/ : /Submit request/);
  }
});

test("owner request panel supports Arabic and English", async () => {
  const { OwnerRequests } = await load("/src/components/club/admin/AccessRequests.tsx");

  for (const ar of [true, false]) {
    const html = renderToStaticMarkup(createElement(OwnerRequests, { ar }));

    assert.match(html, ar ? /طلبات صلاحيات الإدارة/ : /Admin access requests/);
  }
});
