import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { close, load } from "./helpers/render.mjs";

after(close);

test("signup starts with email alone in Arabic and English", async () => {
  const { ApplicantSignup } = await load("/src/components/club/admin/ApplicantSignup.tsx");
  for (const ar of [true, false]) {
    const html = renderToStaticMarkup(createElement(ApplicantSignup, { ar, onBack: () => {} }));
    assert.match(html, /name="email"/);
    assert.match(html, ar ? /إرسال رمز التحقق/ : /Send code/);
    assert.match(html, ar ? /dir="rtl"/ : /dir="ltr"/);
    assert.doesNotMatch(html, /�|name="(code|password|confirm|role|admin|user_id|is_owner)"/);
  }
});

const email = "applicant@example.com";
const password = "example-passphrase";
const token = "001234";
const session = { user: { email, email_confirmed_at: "2026-01-01" } };

async function fixture(result = { data: { session }, error: null }) {
  const { signupFlow } = await load("/src/lib/club/applicant-signup.ts");
  const writes = [];
  const flow = signupFlow({
    async signInWithOtp(args) {
      assert.deepEqual(args, { email, options: { shouldCreateUser: true } });
      return { error: null };
    },
    async verifyOtp(args) {
      assert.deepEqual(args, { email, token, type: "email" });
      return result;
    },
    async updateUser(args) {
      writes.push(args);
      return { error: null };
    },
  });
  assert.equal(await flow.send(" Applicant@example.com "), email);
  return { flow, writes };
}

test("password is saved once after a matching verified OTP session", async () => {
  const { flow, writes } = await fixture();
  await assert.rejects(flow.save(password, password));
  await assert.rejects(flow.verify("123"));
  await flow.verify(token);
  await assert.rejects(flow.save(password, "different"));
  await assert.rejects(flow.save("short", "short"));
  await assert.rejects(flow.save("x".repeat(129), "x".repeat(129)));
  assert.deepEqual(writes, []);
  await flow.save(password, password);
  await assert.rejects(flow.save(password, password));
  assert.deepEqual(writes, [{ password }]);
});

test("expired OTP, missing session, unconfirmed and mismatched accounts cannot set passwords", async () => {
  for (const result of [
    { error: new Error("expired"), data: { session: null } },
    { data: { session: null } },
    { data: { session: { user: { email } } } },
    { data: { session: { user: { ...session.user, email: "other@example.com" } } } },
  ]) {
    const { flow, writes } = await fixture(result);
    await assert.rejects(flow.verify(token));
    await assert.rejects(flow.save(password, password));
    assert.deepEqual(writes, []);
  }
});

test("requesting another code clears prior verification", async () => {
  const { flow, writes } = await fixture();
  await flow.verify(token);
  await flow.send(email);
  await assert.rejects(flow.save(password, password));
  assert.deepEqual(writes, []);
});
