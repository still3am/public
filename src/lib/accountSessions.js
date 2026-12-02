const STORAGE_KEY = "public:remembered-accounts";

function readAccounts() {
  try {
    const accounts = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(accounts) ? accounts.filter(entry => entry?.id && entry?.token) : [];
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
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
}

export function forgetAccounts() {
  try { window.sessionStorage.removeItem(STORAGE_KEY); } catch {}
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
    if (response.ok) {
      const user = await response.json();
      if (user.id === id && !user.is_blocked && !user.disabled) return account.token;
    } else if (response.status !== 401 && response.status !== 403) {
      throw Error("Failed to verify saved session");
    }
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(readAccounts().filter(entry => entry.id !== id)));
  }
  throw Object.assign(Error("Saved session expired"), { expired: true });
}
