import { test } from "node:test";
import assert from "node:assert/strict";
import { handleSubmitForm } from "../supabase/functions/submit-form/index.ts";

const config = { url: "https://test.invalid", secret: "server-only" };
const post = (body, headers = {}) =>
  new Request("https://test.invalid/functions/v1/submit-form", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const answers = { "11111111-1111-4111-8111-111111111111": "سارة" };

function fakeHttp(status = 200, value = "شكرًا لك") {
  const calls = [];
  return {
    calls,
    http: async (url, init) => {
      calls.push({ url, init });
      return Response.json(value, { status });
    },
  };
}

test("a submission reaches the RPC with the service key and the visitor's IP", async () => {
  const mock = fakeHttp();
  const result = await handleSubmitForm(
    post({ slug: "join", answers, website: "" }, { "cf-connecting-ip": "203.0.113.7" }),
    config,
    mock.http,
  );
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { message: "شكرًا لك" });
  assert.equal(mock.calls.length, 2);
  // The attempt is counted first, in its own transaction, so refused submissions count too.
  assert.equal(mock.calls[0].url, "https://test.invalid/rest/v1/rpc/club_form_attempt");
  assert.deepEqual(JSON.parse(mock.calls[0].init.body), { form_slug: "join", ip: "203.0.113.7" });
  assert.equal(mock.calls[1].url, "https://test.invalid/rest/v1/rpc/club_submit_form");
  for (const call of mock.calls)
    assert.equal(call.init.headers.authorization, "Bearer server-only");
  assert.deepEqual(JSON.parse(mock.calls[1].init.body), {
    form_slug: "join",
    answers,
    website: "",
    ip: "203.0.113.7",
  });
});

test("a rate-limited attempt is refused without submitting", async () => {
  const mock = fakeHttp(400, { code: "P0001", message: "form_rate_limited" });
  const result = await handleSubmitForm(post({ slug: "join", answers }), config, mock.http);
  assert.equal(result.status, 429);
  assert.equal(mock.calls.length, 1);
});

test("without Cloudflare's header the first forwarded address is used", async () => {
  const mock = fakeHttp();
  await handleSubmitForm(
    post({ slug: "join", answers }, { "x-forwarded-for": "198.51.100.4, 10.0.0.1" }),
    config,
    mock.http,
  );
  assert.equal(JSON.parse(mock.calls[1].init.body).ip, "198.51.100.4");
});

test("database refusals come back as their code with a matching status", async () => {
  for (const [code, status, detail] of [
    ["form_invalid", 400, "11111111-1111-4111-8111-111111111111"],
    ["form_rejected", 400, null],
    ["form_not_found", 404, null],
    ["form_closed", 409, null],
    ["form_full", 409, null],
    ["form_duplicate", 409, "q"],
    ["form_rate_limited", 429, null],
  ]) {
    const mock = fakeHttp(400, { code: "P0001", message: code, details: detail });
    const result = await handleSubmitForm(post({ slug: "join", answers }), config, mock.http);
    assert.equal(result.status, status, code);
    const body = await result.json();
    assert.equal(body.error, code);
    if (code === "form_invalid") assert.equal(body.question, detail);
  }
  const mock = fakeHttp(500, { message: "boom" });
  assert.equal(
    (await handleSubmitForm(post({ slug: "join", answers }), config, mock.http)).status,
    502,
  );
});

test("bad requests never reach the database", async () => {
  const mock = fakeHttp();
  for (const req of [
    new Request("https://test.invalid", { method: "GET" }),
    post("not json"),
    post({ slug: "Join Us", answers }),
    post({ slug: "join", answers: [] }),
    post({ slug: "join", answers: { x: "a".repeat(40000) } }),
  ])
    assert.ok((await handleSubmitForm(req, config, mock.http)).status >= 400);
  assert.equal(mock.calls.length, 0);
  const preflight = await handleSubmitForm(
    new Request("https://test.invalid", { method: "OPTIONS" }),
    config,
    mock.http,
  );
  assert.equal(preflight.status, 204);
});
