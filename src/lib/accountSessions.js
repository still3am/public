export const ACCOUNT_SESSIONS_KEY = "public:remembered-accounts";

function parseAccounts(value) {
  const accounts = JSON.parse(value || "[]");
  return Array.isArray(accounts) ? accounts.filter(entry => entry?.id && entry?.token) : [];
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

// Validate with only the remembered session so a login cookie can't make an
// expired account look valid or return the identity of the current account.
export async function verifyRememberedAccount(id, appId) {
  const account = readAccounts().find(entry => entry.id === id);
  if (account) {
    const response = await fetch("/api/apps/" + encodeURIComponent(appId) + "/entities/User/me", {
      credentials: "omit",
      cache: "no-store",
      headers: { Authorization: "Bearer " + account.token, "X-App-Id": appId },
      signal: AbortSignal.timeout(10000),
    });
    const latest = readAccounts();
    if (latest.find(entry => entry.id === id)?.token !== account.token) {
      throw Error("Saved session changed during verification");
    }
    if (response.ok) {
      const user = await response.json();
      if (user.id === id && !user.is_blocked && !user.disabled) return account.token;
    } else if (response.status !== 401 && response.status !== 403) {
      throw Error("Failed to verify saved session");
    }
    const remaining = readAccounts().filter(entry => entry.id !== id || entry.token !== account.token);
    window.localStorage.setItem(ACCOUNT_SESSIONS_KEY, JSON.stringify(remaining));
  }
  throw Object.assign(Error("Saved session expired"), { expired: true });
}
