import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { close, load } from "./helpers/render.mjs";

after(close);

test("registration never exposes administrative role selection", async () => {
  const { ApplicantSignup } = await load("/src/components/club/admin/ApplicantSignup.tsx");

  for (const ar of [true, false]) {
    const html = renderToStaticMarkup(
      createElement(ApplicantSignup, {
        ar,
        onBack: () => {},
      }),
    );

    assert.match(html, /name="email"/);
    assert.match(html, /name="password"/);
    assert.match(html, /name="confirm"/);

    assert.doesNotMatch(html, /name="(role|admin|user_id|is_owner)"/);
  }
});

test("registration supports Arabic and English", async () => {
  const { ApplicantSignup } = await load("/src/components/club/admin/ApplicantSignup.tsx");

  const arabic = renderToStaticMarkup(
    createElement(ApplicantSignup, {
      ar: true,
      onBack: () => {},
    }),
  );

  const english = renderToStaticMarkup(
    createElement(ApplicantSignup, {
      ar: false,
      onBack: () => {},
    }),
  );

  assert.match(arabic, /إنشاء حساب جديد/);
  assert.match(arabic, /تأكيد كلمة المرور/);
  assert.match(arabic, /dir="rtl"/);

  assert.match(english, /Create account/);
  assert.match(english, /Confirm password/);
  assert.match(english, /dir="ltr"/);
});

test("registration renders two protected password inputs", async () => {
  const { ApplicantSignup } = await load("/src/components/club/admin/ApplicantSignup.tsx");

  const html = renderToStaticMarkup(
    createElement(ApplicantSignup, {
      ar: false,
      onBack: () => {},
    }),
  );

  assert.equal((html.match(/type="password"/g) || []).length, 2);

  assert.equal((html.match(/minLength="14"/gi) || []).length, 2);

  assert.match(html, /does not grant admin access/);
});
