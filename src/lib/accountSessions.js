export const ACCOUNT_SESSIONS_KEY = "public:remembered-accounts";

function parseAccounts(value) {
  const accounts = JSON.parse(value || "[]");
  if (!Array.isArray(accounts)) return [];
  const seen = new Set();
  return accounts.filter(entry => {
    if (typeof entry?.id !== "string" || !entry.id || typeof entry?.token !== "string" || !entry.token || seen.has(entry.id)) return false;
    seen.add(entry.id);
    return true;
  });
}

function readAccounts() {
  try {
    const saved = window.localStorage.getItem(ACCOUNT_SESSIONS_KEY);
    if (saved !== null) return parseAccounts(saved);

    // Carry over accounts already remembered in this tab before the upgrade.
    const previous = window.sessionStorage.getItem(ACCOUNT_SESSIONS_KEY);
    const accounts = parseAccounts(previous);
    if (previous) {
      window.localStorage.setItem(ACCOUNT_SESSIONS_KEY, JSON.stringify(accounts));
      window.sessionStorage.removeItem(ACCOUNT_SESSIONS_KEY);
    }
    return accounts;
  } catch {
    return [];
  }
}

export function listAccounts() {
  return readAccounts().map(({ id, name, email, avatarUrl }) => ({ id, name, email, avatarUrl }));
}

export function rememberAccount(user, token) {
  if (!user?.id || !token) throw Error("An authenticated session is required");
  const accounts = readAccounts().filter(account => account.id !== user.id);
  accounts.unshift({ id: user.id, name: user.display_name || user.full_name || user.email || "PUBLIC listener", email: user.email || "", avatarUrl: user.avatar_url || "", token });
  window.localStorage.setItem(ACCOUNT_SESSIONS_KEY, JSON.stringify(accounts));
}

export function forgetAccounts() {
  // An empty list prevents older tabs from restoring their legacy account list.
  try { window.localStorage.setItem(ACCOUNT_SESSIONS_KEY, "[]"); } catch {}
  try { window.sessionStorage.removeItem(ACCOUNT_SESSIONS_KEY); } catch {}
}

// A picker opened in another tab must never restore a cleared or replaced session.
export function assertCurrentAccountContext(currentId, currentToken, {afterClear=false}={}) {
  const storage = window.localStorage;
  const activeId = storage.getItem("public:active-account");
  if (!currentToken || storage.getItem("base44_access_token") !== currentToken ||
      (!afterClear && activeId !== currentId) || (afterClear && activeId && activeId !== currentId)) {
    throw Error("Saved session changed during verification");
  }
}
export function assertAccountSwitchContext(currentId, currentToken, targetId, targetToken, options) {
  assertCurrentAccountContext(currentId, currentToken, options);
  if (readAccounts().find(entry => entry.id === targetId)?.token !== targetToken) {
    throw Error("Saved session changed during verification");
  }
}

// Validate with only the remembered session so a login cookie can't make an
// expired account look valid or return the identity of the current account.
export async function verifyRememberedAccount(id, appId, { signal } = {}) {
  const account = readAccounts().find(entry => entry.id === id);
  if (account) {
    // AbortSignal.timeout is not available on some installed Safari versions.
    // Keep the deadline through response decoding, not just the initial fetch.
    const controller = new AbortController();
    const abort = () => controller.abort();
    const cancelled = () => Object.assign(Error("Saved session verification cancelled"), { cancelled: true });
    if (signal?.aborted) throw cancelled();
    signal?.addEventListener("abort", abort, { once: true });
    const timeout = setTimeout(abort, 10000);
    const assertUnchanged = () => {
      if (signal?.aborted) throw cancelled();
      if (controller.signal.aborted) throw Error("Saved session verification timed out");
      if (readAccounts().find(entry => entry.id === id)?.token !== account.token) {
        throw Error("Saved session changed during verification");
      }
    };
    try {
      const response = await fetch("/api/apps/" + encodeURIComponent(appId) + "/entities/User/me", {
        credentials: "omit",
        cache: "no-store",
        headers: { Authorization: "Bearer " + account.token, "X-App-Id": appId },
        signal: controller.signal,
      });
      assertUnchanged();
      if (response.ok) {
        const user = await response.json();
        // Decoding the response can yield to a sign-out or cancellation.
        assertUnchanged();
        if (!user || typeof user.id !== "string" || !user.id) throw Error("Failed to verify saved session");
        if (user.id === id && !user.is_blocked && !user.disabled) return account.token;
      } else if (response.status !== 401 && response.status !== 403) {
        throw Error("Failed to verify saved session");
      }
      assertUnchanged();
      const remaining = readAccounts().filter(entry => entry.id !== id || entry.token !== account.token);
      window.localStorage.setItem(ACCOUNT_SESSIONS_KEY, JSON.stringify(remaining));
    } catch (error) {
      if (signal?.aborted) throw cancelled();
      if (controller.signal.aborted) throw Error("Saved session verification timed out");
      throw error;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", abort);
    }
  }
  throw Object.assign(Error("Saved session expired"), { expired: true });
}
