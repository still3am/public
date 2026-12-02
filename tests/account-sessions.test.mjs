import assert from "node:assert/strict";
import { forgetAccounts, listAccounts, rememberAccount, verifyRememberedAccount } from "../src/lib/accountSessions.js";

const saved = new Map();
globalThis.window = { sessionStorage: {
  getItem: key => saved.get(key),
  setItem: (key, value) => saved.set(key, value),
  removeItem: key => saved.delete(key),
} };
rememberAccount({ id: "one", display_name: "First listener" }, "mock-one");
rememberAccount({ id: "two", display_name: "Second listener" }, "mock-two");
rememberAccount({ id: "one", display_name: "First listener" }, "mock-one-renewed");
assert.deepEqual(listAccounts().map(account => account.id), ["one", "two"]);
assert.ok(listAccounts().every(account => !Object.hasOwn(account, "token")));

globalThis.fetch = async (url, options) => {
  assert.equal(url, "/api/apps/demo/entities/User/me");
  assert.equal(options.credentials, "omit");
  assert.equal(options.headers.Authorization, "Bearer mock-one-renewed");
  return Response.json({ id: "one" });
};
assert.equal(await verifyRememberedAccount("one", "demo"), "mock-one-renewed");

globalThis.fetch = async () => new Response(null, { status: 503 });
await assert.rejects(verifyRememberedAccount("two", "demo"), { message: "Failed to verify saved session" });
assert.equal(listAccounts().length, 2, "connection errors keep remembered accounts available for retry");

globalThis.fetch = async () => Response.json({ id: "one" });
await assert.rejects(verifyRememberedAccount("two", "demo"), { expired: true });
assert.deepEqual(listAccounts().map(account => account.id), ["one"], "a session for the wrong identity is discarded");

globalThis.fetch = async () => new Response(null, { status: 401 });
await assert.rejects(verifyRememberedAccount("one", "demo"), { expired: true });
assert.deepEqual(listAccounts(), []);

rememberAccount({ id: "one" }, "mock-one");
forgetAccounts();
assert.deepEqual(listAccounts(), []);
console.log("PASS: remembered accounts, identity validation, expired sessions, retry and sign-out");
