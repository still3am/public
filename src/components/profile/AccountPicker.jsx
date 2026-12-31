import {BrandMark} from '@/components/Logo';
import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, Plus } from "lucide-react";
import Avatar from "@/components/Avatar";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { base44 } from "@/api/base44Client";
import { appParams } from "@/lib/app-params";
import { clearPersonalData } from "@/lib/clearPersonalData";
import { ACCOUNT_SESSIONS_KEY, listAccounts, rememberAccount, verifyRememberedAccount, assertAccountSwitchContext, assertCurrentAccountContext } from "@/lib/accountSessions";

const rowClass = "flex min-h-[72px] w-full items-center gap-3 px-4 py-3 text-left";

function AccountLabel({ name, email }) {
  return <span className="min-w-0 flex-1">
    <span className="block truncate text-sm font-semibold">{name}</span>
    {email && email !== name && <span className="block truncate text-xs text-muted-foreground">{email}</span>}
  </span>;
}

export default function AccountPicker({ user, onClose, restoreFocus = null }) {
  const [accounts, setAccounts] = useState(listAccounts);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [switchPhase, setSwitchPhase] = useState("");
  const busy = useRef(false);
  const operation = useRef(null);
  const titleRef = useRef(null);
  useEffect(() => {
    const refresh = event => {
      if (event.key === ACCOUNT_SESSIONS_KEY || event.key === null) setAccounts(listAccounts());
    };
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      if (operation.current?.phase === "verify") operation.current.controller.abort();
    };
  }, []);
  function cancelVerification(restore = true) {
    const active = operation.current;
    if (active?.phase !== "verify") return false;
    operation.current = null;
    active.controller.abort();
    busy.current = false;
    setPending("");
    setSwitchPhase("");
    setError("");
    setNotice("Switch cancelled. Your current account is unchanged.");
    if (restore) requestAnimationFrame(() => active.trigger?.isConnected && active.trigger.focus({ preventScroll: true }));
    return true;
  }
  const close = () => {
    if (!busy.current || cancelVerification(false)) onClose();
  };

  function addAccount() {
    if (busy.current) return;
    busy.current=true;setPending("add");setError("");setNotice("");
    try {
      assertCurrentAccountContext(user.id, appParams.token);
      rememberAccount(user, appParams.token);
      window.location.assign("/login?switchAccount=1&returnTo=%2Fprofile");
    } catch (failure) {
      setError(failure.message === "Saved session changed during verification" ? "Your session changed. Reopen PUBLIC before adding an account." : "This account couldn’t be remembered in this browser.");busy.current=false;setPending("");
    }
  }

  async function switchAccount(id, trigger) {
    if (busy.current || id === user.id) return;
    const active = { controller: new AbortController(), phase: "verify", trigger };
    operation.current = active;
    busy.current = true;
    setPending(id);
    setSwitchPhase("verify");
    setError("");
    setNotice("");
    try {
      const currentToken = appParams.token;
      assertCurrentAccountContext(user.id, currentToken);
      const token = await verifyRememberedAccount(id, appParams.appId, { signal: active.controller.signal });
      if (operation.current !== active || active.controller.signal.aborted) return;
      assertAccountSwitchContext(user.id, currentToken, id, token);
      // After confirmation begins, do not interrupt the account data boundary.
      active.phase = "commit";
      setSwitchPhase("commit");
      rememberAccount(user, currentToken);
      await clearPersonalData();
      assertAccountSwitchContext(user.id, currentToken, id, token, {afterClear:true});
      base44.auth.setToken(token);
      if (window.localStorage.getItem("base44_access_token") !== token) throw Error("Session storage unavailable");
      window.location.replace("/profile");
    } catch (failure) {
      if (operation.current !== active || active.controller.signal.aborted) return;
      operation.current = null;
      setSwitchPhase("");
      setAccounts(listAccounts());
      setError(failure.expired ? "That session expired. Add the account again to sign in." : failure.message === "Saved session changed during verification" ? "Your session changed in another tab. Reopen PUBLIC before switching." : "Couldn’t switch accounts. Check your connection and reopen the account picker.");
      busy.current = false;
      setPending("");
    }
  }

  const name = user.display_name || user.full_name || user.email || "PUBLIC listener";

  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent data-public-dialog showClose={!pending || switchPhase === "verify"} className="flex flex-col max-w-[440px] gap-4 overflow-hidden rounded-[28px] p-5 max-md:inset-x-0 max-md:top-auto max-md:bottom-0 max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-b-none max-md:pb-[max(1.25rem,env(safe-area-inset-bottom))] max-md:animate-none max-md:max-h-[92dvh]"
      onOpenAutoFocus={event => {
        if (!titleRef.current) return;
        event.preventDefault();
        titleRef.current.focus({ preventScroll: true });
      }}
      onCloseAutoFocus={event => {
        if (!restoreFocus) return;
        event.preventDefault();
        restoreFocus();
      }}>
      <header className="shrink-0 pr-12 pt-1">
        <DialogTitle ref={titleRef} tabIndex={-1}>Switch accounts</DialogTitle>
        <DialogDescription className="mt-1">Choose a <BrandMark/> account.</DialogDescription>
      </header>
      <ul className="min-h-0 overflow-y-auto overscroll-contain rounded-2xl border border-border">
        <li className={rowClass + " bg-foreground/[0.04]"} aria-current="true">
          <Avatar user={user} size={44} />
          <AccountLabel name={name} email={user.email} />
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-foreground text-background">
            <Check size={15} aria-hidden="true" /><span className="sr-only">Current account</span>
          </span>
        </li>
        {accounts.filter(account => account.id !== user.id).map(account => (
          <li key={account.id}>
            <button type="button" className={rowClass + " hover:bg-foreground/[0.04] focus-visible:outline-offset-[-3px] disabled:opacity-60"} disabled={!!pending} onClick={event => switchAccount(account.id, event.currentTarget)}>
              <Avatar user={{ id: account.id, display_name: account.name, avatar_url: account.avatarUrl }} size={44} />
              <AccountLabel name={account.name} email={account.email} />
              {pending === account.id ? <span className="shrink-0 text-xs text-muted-foreground">{switchPhase === "commit" ? "Switching…" : "Checking…"}</span> : <ChevronRight size={17} className="shrink-0 text-muted-foreground" />}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-60" disabled={!!pending} onClick={addAccount}>
        <Plus size={18} aria-hidden="true" /> {pending==="add"?"Opening sign-in…":"Add existing account"}
      </button>
      {switchPhase === "verify" && <button type="button" className="flex min-h-11 shrink-0 items-center justify-center rounded-full text-sm font-medium text-foreground hover:bg-foreground/[0.05] active:scale-[0.98] motion-reduce:transform-none" onClick={() => cancelVerification()}>Cancel switch</button>}
      {pending && <p role="status" className="sr-only">{pending==="add"?"Opening sign-in":switchPhase==="commit"?"Switching accounts":"Checking the saved session. You can cancel."}</p>}
      {notice && <p role="status" className="text-xs text-muted-foreground">{notice}</p>}
      {error && <p role="alert" className="text-sm text-muted-foreground">{error}</p>}
    </DialogContent>
  </Dialog>;
}
