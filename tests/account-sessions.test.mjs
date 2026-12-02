import assert from "node:assert/strict";
import { ACCOUNT_SESSIONS_KEY, forgetAccounts, listAccounts, rememberAccount, verifyRememberedAccount } from "../src/lib/accountSessions.js";

function storage(saved = new Map()) {
  return {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
    removeItem: key => saved.delete(key),
  };
}

const persistent = storage();
const previousTab = storage();
globalThis.window = { localStorage: persistent, sessionStorage: previousTab };
previousTab.setItem(ACCOUNT_SESSIONS_KEY, JSON.stringify([{ id: "legacy", name: "Legacy session", token: "mock-legacy" }]));
assert.deepEqual(listAccounts().map(account => account.id), ["legacy"]);
assert.equal(previousTab.getItem(ACCOUNT_SESSIONS_KEY), null);

window = { localStorage: persistent, sessionStorage: storage() };
assert.deepEqual(listAccounts().map(account => account.id), ["legacy"], "accounts survive closing and opening a tab");
forgetAccounts();
previousTab.setItem(ACCOUNT_SESSIONS_KEY, JSON.stringify([{ id: "legacy", token: "mock-legacy" }]));
window.sessionStorage = previousTab;
assert.deepEqual(listAccounts(), [], "sign-out prevents restoring old tab sessions");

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
rememberAccount({ id: "one" }, "mock-one");
let respond;
globalThis.fetch = () => new Promise(resolve => { respond = resolve; });
const verifying = verifyRememberedAccount("one", "demo");
forgetAccounts();
respond(Response.json({ id: "one" }));
await assert.rejects(verifying, { message: "Saved session changed during verification" });
assert.deepEqual(listAccounts(), []);
console.log("PASS: remembered accounts, identity validation, expired sessions, retry and sign-out");
