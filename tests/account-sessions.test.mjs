import assert from "node:assert/strict";
import { ACCOUNT_SESSIONS_KEY, forgetAccounts, listAccounts, rememberAccount, verifyRememberedAccount, assertAccountSwitchContext } from "../src/lib/accountSessions.js";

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
// Sign-out after fetch resolves but before its body has decoded.
rememberAccount({id:"one"}, "mock-one");
let parseBody;
globalThis.fetch = async () => ({ok:true, json:()=>new Promise(resolve=>{parseBody=resolve;})});
const reading = verifyRememberedAccount("one","demo");
await Promise.resolve();
forgetAccounts();
parseBody({id:"one"});
await assert.rejects(reading,{message:"Saved session changed during verification"});
assert.deepEqual(listAccounts(),[]);

rememberAccount({id:"one"}, "mock-one");
rememberAccount({id:"two"}, "mock-two");
persistent.setItem("base44_access_token","mock-one");
persistent.setItem("public:active-account","one");
assert.doesNotThrow(()=>assertAccountSwitchContext("one","mock-one","two","mock-two"));
persistent.removeItem("public:active-account");
assert.doesNotThrow(()=>assertAccountSwitchContext("one","mock-one","two","mock-two",{afterClear:true}));
persistent.setItem("base44_access_token","changed");
assert.throws(()=>assertAccountSwitchContext("one","mock-one","two","mock-two",{afterClear:true}),/Saved session changed/);
persistent.setItem("base44_access_token","mock-one");
forgetAccounts();
assert.throws(()=>assertAccountSwitchContext("one","mock-one","two","mock-two",{afterClear:true}),/Saved session changed/);
rememberAccount({id:"two"}, "mock-two");
globalThis.fetch=async()=>Response.json({});
await assert.rejects(verifyRememberedAccount("two","demo"),{message:"Failed to verify saved session"});
assert.deepEqual(listAccounts().map(a=>a.id),["two"],"incomplete response cannot discard accounts");
persistent.setItem(ACCOUNT_SESSIONS_KEY,JSON.stringify([{id:"two",token:"mock-two"},{id:"two",token:"duplicate"},{id:123,token:"x"},{id:"bad",token:{}}]));
assert.deepEqual(listAccounts().map(a=>a.id),["two"]);
// Cancellation must never discard an otherwise expired-looking saved session.
const cancel = new AbortController();
let completeVerification;
globalThis.fetch = (_url, options) => new Promise(resolve => {
  assert.ok(options.signal instanceof AbortSignal);
  completeVerification = resolve;
});
const cancelled = verifyRememberedAccount("two", "demo", { signal: cancel.signal });
cancel.abort();
completeVerification(new Response(null, { status: 401 }));
await assert.rejects(cancelled, { cancelled: true });
assert.deepEqual(listAccounts().map(a=>a.id), ["two"]);
let decode;
const duringJson = new AbortController();
globalThis.fetch = async () => ({ ok:true, json:()=>new Promise(resolve=>{decode=resolve;}) });
const cancelledDecode = verifyRememberedAccount("two","demo",{signal:duringJson.signal});
await Promise.resolve();
duringJson.abort();
decode({ id:"other" });
await assert.rejects(cancelledDecode,{cancelled:true});
assert.deepEqual(listAccounts().map(a=>a.id),["two"]);
const preAborted = new AbortController(); preAborted.abort();
globalThis.fetch = () => { throw Error("must not start network"); };
await assert.rejects(verifyRememberedAccount("two","demo",{signal:preAborted.signal}),{cancelled:true});
// Deadline aborts the request and never removes an unverified account.
const savedSetTimeout=globalThis.setTimeout, savedClearTimeout=globalThis.clearTimeout;
let fireDeadline, cleared=false;
try {
  globalThis.setTimeout=(fn,ms)=>{ assert.equal(ms,10000); fireDeadline=fn; return 123; };
  globalThis.clearTimeout=id=>{ assert.equal(id,123); cleared=true; };
  globalThis.fetch=(_url,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener("abort",()=>reject(Error("aborted")),{once:true}));
  const timedOut=verifyRememberedAccount("two","demo");
  fireDeadline();
  await assert.rejects(timedOut,{message:"Saved session verification timed out"});
  assert.equal(cleared,true);
  assert.deepEqual(listAccounts().map(a=>a.id),["two"]);
} finally { globalThis.setTimeout=savedSetTimeout; globalThis.clearTimeout=savedClearTimeout; }
const savedTimeout = AbortSignal.timeout;
try {
  AbortSignal.timeout = undefined;
  globalThis.fetch = async () => Response.json({id:"two"});
  assert.equal(await verifyRememberedAccount("two","demo"),"mock-two");
} finally { AbortSignal.timeout = savedTimeout; }
console.log("PASS: remembered accounts, identity validation, expired sessions, cancellation, legacy Safari and sign-out");
