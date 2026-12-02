import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import PureControls from "@/components/PureControls";
import { usePlayer } from "@/context/PlayerContext";
import { ArrowLeft, AudioLines, Play, Pause, X, Lightbulb, GitMerge, Trash2, ChevronRight, Sparkles, BarChart3, Loader2, LogIn, LogOut, Sun, Moon, Shield, Headphones, FileText } from "lucide-react";
import { reportActionError } from "@/lib/actionError";
import { useTheme } from "@/lib/useTheme";
import { useAuth } from "@/lib/AuthContext";
import { clearPersonalData } from "@/lib/clearPersonalData";
import { useSafety } from "@/context/SafetyContext";
import { onboardingComplete } from "@/lib/onboardingModel";
import { base44 } from "@/api/base44Client";
import { appParams } from "@/lib/app-params";
import { forgetAccounts, listAccounts, rememberAccount, verifyRememberedAccount } from "@/lib/accountSessions";

/** @param {any} props */
function SettingRow({ icon: Icon, title, description, children, to, onClick, danger = false, disabled = false }) {
  const content = <><span className={"w-9 h-9 rounded-xl grid place-items-center shrink-0 " + (danger ? "bg-red-500/10 text-red-500" : "bg-foreground/[0.06] text-foreground/75")}><Icon size={18} /></span><span className="min-w-0 flex-1"><span className={"block text-sm font-semibold leading-snug " + (danger ? "text-red-500" : "")}>{title}</span>{description && <span className="block text-xs text-muted-foreground leading-relaxed mt-0.5">{description}</span>}</span>{children || <ChevronRight size={16} className="shrink-0 text-muted-foreground/60" />}</>;
  const cls = "w-full min-h-[64px] flex items-center gap-3 px-4 py-3 text-left";
  return to ? <Link to={to} onClick={onClick} className={cls + " hover:bg-foreground/[0.04] transition-colors"}>{content}</Link> : onClick ? <button type="button" disabled={disabled} onClick={onClick} className={cls + " hover:bg-foreground/[0.04] transition-colors disabled:opacity-50"}>{content}</button> : <div className={cls}>{content}</div>;
}
/** @param {any} props */
function SettingSwitch({ checked, onChange, busy, label, showSpinner = true }) {
  return <button type="button" role="switch" aria-label={label} aria-checked={checked} aria-busy={busy} disabled={busy} onClick={() => onChange(!checked)} className="w-14 h-11 shrink-0 grid place-items-center focus-visible:ring-2 focus-visible:ring-ring rounded-xl disabled:opacity-50">
  <span className={"relative w-12 h-7 rounded-full transition-colors " + (checked ? "bg-foreground" : "bg-foreground/20")}><span className={"absolute top-1 left-1 w-5 h-5 rounded-full shadow-sm transition-transform " + (checked ? "translate-x-5 bg-background" : "translate-x-0 bg-background")}>{busy && showSpinner && <Loader2 size={12} className="absolute inset-1 animate-spin text-foreground" />}</span></span>
 </button>;
}
/** @param {any} props */
function SettingGroup({ title, children }) {
  return <section className="space-y-2"><h3 className="px-2 text-[11px] font-semibold uppercase tracking-[.12em] text-muted-foreground">{title}</h3><div className="rounded-2xl border border-border/70 bg-card overflow-hidden divide-y divide-border/60">{children}</div></section>;
}
/** @param {any} props */
export default function SettingsSheet({ onClose, onDeleteAccount }) {
  const player = usePlayer();
  const [pureOpen, setPureOpen] = useState(false);
  const safety = useSafety(),{ user } = useAuth(),theme = useTheme();
  const artist=user?.creator_role==="artist";
  const [saving] = useState("");const [unblocking,setUnblocking]=useState(""),[loggingOut,setLoggingOut]=useState(false);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [accounts, setAccounts] = useState(listAccounts);
  const [switching, setSwitching] = useState("");
  const [accountError, setAccountError] = useState("");
  const switchLock = useRef(false);
  const lock=useRef(false),logoutLock=useRef(false),blockedLock=useRef(false);
  const [privateProfile,setPrivateProfile]=useState(null);
  const [privacyBusy,setPrivacyBusy]=useState(false),[privacyError,setPrivacyError]=useState("");
  async function savePrivacy(enabled){
    if(lock.current||logoutLock.current||switchLock.current)return;
    lock.current=true;setPrivacyBusy(true);setPrivacyError("");
    try{
      const result=await base44.functions.invoke("usersByIds",{action:"profile_privacy",enabled});
      if(result.data?.enabled!==enabled)throw Error("Privacy update failed.");
      setPrivateProfile(enabled);
      window.dispatchEvent(new Event("profiles:changed"));
    }catch{setPrivacyError("Could not save privacy. Try again.");}
    finally{lock.current=false;setPrivacyBusy(false);}
  }
  useEffect(()=>{
    let active=true;
    base44.functions.invoke("usersByIds",{action:"profile_privacy"}).then(result=>{
      if(typeof result.data?.enabled!=="boolean")throw Error("Privacy unavailable.");
      if(active)setPrivateProfile(result.data.enabled);
    }).catch(()=>{if(active)setPrivacyError("Could not load privacy. Reopen Settings to retry.");});
    return()=>{active=false;};
  },[user?.id]);

  useEffect(()=>{const previous=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.body.style.overflow=previous;};},[]);
  async function endSession() {
    if (logoutLock.current || lock.current || blockedLock.current || switchLock.current) return;
    logoutLock.current = true;
    setLoggingOut(true);
    try {
      forgetAccounts();
      await clearPersonalData().catch(() => {});
      base44.auth.logout(window.location.origin + "/");
    } catch (error) {
      logoutLock.current = false;
      setLoggingOut(false);
      reportActionError(error, "Couldn’t sign out. Please try again.");
    }
  }

  function addAccount() {
    if (switchLock.current || logoutLock.current || lock.current || blockedLock.current) return;
    try {
      rememberAccount(user, appParams.token);
      window.location.assign("/login?switchAccount=1&returnTo=%2Fprofile");
    } catch {
      setAccountError("This account couldn’t be remembered in this browser tab.");
    }
  }

  async function switchAccount(id) {
    if (id === user?.id || switchLock.current || logoutLock.current || lock.current || blockedLock.current) return;
    switchLock.current = true;
    setSwitching(id);
    setAccountError("");
    try {
      const token = await verifyRememberedAccount(id, appParams.appId);
      rememberAccount(user, appParams.token);
      await clearPersonalData();
      base44.auth.setToken(token);
      if (window.localStorage.getItem("base44_access_token") !== token) throw Error("Session storage unavailable");
      window.location.replace("/profile");
    } catch (error) {
      setAccounts(listAccounts());
      setAccountError(error.expired ? "That session expired. Use Add existing account to sign in again." : "Couldn’t switch accounts. Please try again.");
      switchLock.current = false;
      setSwitching("");
    }
  }
  async function unblock(row) {
    if (blockedLock.current || logoutLock.current || switchLock.current) return;
    blockedLock.current = true;setUnblocking(row.id);
    try {await base44.functions.invoke("safety", { action: "block", user_id: row.blocked_user_id, blocked: false });await safety.reload();window.dispatchEvent(new Event("catalog:invalidate"));}
    catch (error) {reportActionError(error, "Couldn’t unblock this account.");} finally
    {blockedLock.current = false;setUnblocking("");}
  }
  const dialog = <div role="dialog" aria-modal="true" aria-label={pureOpen ? "PURE settings" : "Settings"} data-public-dialog tabIndex={-1} onKeyDown={(e) => {if (e.key === "Escape") {e.stopPropagation();if (pureOpen) setPureOpen(false);else onClose();}}} className="profile-settings-dialog fixed inset-0 z-[80] flex items-end md:items-center justify-center md:p-5">
  <div className="absolute inset-0 bg-black/55 backdrop-blur-md" onClick={onClose} />
  <div className="profile-settings-panel relative w-full md:max-w-lg max-h-[92dvh] md:max-h-[86dvh] flex flex-col bg-background text-foreground border border-border/70 rounded-t-[28px] md:rounded-[28px] shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 duration-200">
   <header className="shrink-0 px-5 pt-3 pb-4 border-b border-border/60 bg-background">
    <div aria-hidden="true" className="md:hidden mx-auto w-9 h-1 rounded-full bg-foreground/20 mb-3" />
    <div className="flex justify-between items-center gap-3"><div className="flex items-center gap-3">{pureOpen && <button data-navigation-circle="" type="button" aria-label="Back to settings" onClick={() => {setPureOpen(false);}} className="w-11 h-11 rounded-full bg-foreground/[0.06] grid place-items-center shrink-0"><ArrowLeft size={19} /></button>}<div><h2 className="text-2xl font-bold tracking-tight">{pureOpen ? "PURE" : "Settings"}</h2><p className="text-xs text-muted-foreground mt-1 hidden">{pureOpen ? "Your sound, fine-tuned." : "Make PUBLIC feel right for you."}</p></div></div><button type="button" onClick={onClose} className="w-11 h-11 rounded-full bg-foreground/[0.06] grid place-items-center hover:bg-foreground/10 shrink-0" aria-label="Close settings"><X size={20} /></button></div>
   </header>
   <div className={"profile-settings-groups " + (pureOpen ? "settings-detail " : "") + "min-h-0 overflow-y-auto overscroll-contain px-4 md:px-5 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-6"}>
    {pureOpen ? <div className="space-y-5">
     {player.currentTrack ? <section aria-label="Listening preview" className="flex items-center gap-3 rounded-2xl border bg-card p-4"><span className="w-10 h-10 rounded-xl bg-foreground/5 grid place-items-center shrink-0"><AudioLines size={20} /></span><div className="flex-1 min-w-0"><p className="text-[9px] font-semibold tracking-[.14em] text-muted-foreground mb-1">LISTENING PREVIEW</p><p className="text-sm font-semibold truncate">{player.currentTrack.title}</p><p className="text-xs text-muted-foreground truncate mt-0.5">{player.currentTrack.artist || player.currentTrack.uploader_name}</p></div><button type="button" onClick={() => player.togglePlay()} aria-label={player.isPlaying ? "Pause preview" : "Play preview"} className="w-11 h-11 rounded-full bg-foreground text-background grid place-items-center shrink-0">{player.isPlaying ? <Pause size={18} /> : <Play size={18} className="ml-0.5" />}</button></section> : <p className="text-xs text-muted-foreground leading-relaxed px-1">Start a song and return here to hear your adjustments as you make them.</p>}
     <PureControls />
     <p className="text-[11px] text-muted-foreground leading-relaxed px-1">PURE applies to music playing on this device, including songs saved for offline listening.</p>
    </div> : <>
    <SettingGroup title="Listening & appearance">
     {user && !onboardingComplete(user) && <SettingRow icon={Sparkles} title="Finish setting up PUBLIC" description="Your taste, people and profile colors" onClick={() => {onClose();window.dispatchEvent(new Event("onboarding:open"));}} />}
     <SettingRow icon={AudioLines} title="PURE" description="Clarity, body and balanced sound" onClick={() => setPureOpen(true)}>{player.pure?.enabled && !player.pureSuspended && <span className="w-1.5 h-1.5 rounded-full bg-foreground/60" aria-label="PURE enabled" />}<ChevronRight size={16} className="text-muted-foreground/60 shrink-0" /></SettingRow>
     <SettingRow icon={GitMerge} title="Song transitions" description="Crossfade and gapless playback" to="/settings/transitions" onClick={onClose} />
     <SettingRow icon={theme.isDark ? Moon : Sun} title="Appearance" description={theme.isDark ? "Dark backgrounds, softer light" : "Light backgrounds, clear contrast"}><SettingSwitch label="Appearance" checked={theme.isDark} onChange={theme.toggle} /></SettingRow>
    </SettingGroup>
    {user?.role !== "admin" && <SettingGroup title="Creator">
     <SettingRow icon={Sparkles} title={artist?"Approved artist":user?.creator_role==="uploader"?"Uploader access":"Become an artist"} description={artist?"Verified by PUBLIC":user?.creator_role==="uploader"?"Music uploads approved by an admin":"Register your artist profile for admin review"} to="/artist-registration" onClick={onClose}/>
     {artist && <SettingRow icon={BarChart3} title="Artist dashboard" description="Plays, likes and followers" to="/artist-dashboard" onClick={onClose} />}
    </SettingGroup>}
    <SettingGroup title="Help & privacy">
     <SettingRow icon={Shield} title="Private profile" description="Only you can see your full profile.">
      <SettingSwitch label="Private profile" checked={privateProfile===true} onChange={savePrivacy} busy={privacyBusy||privateProfile===null} showSpinner={false}/>
     </SettingRow>
     {privacyError&&<p role="status" className="px-4 py-2 text-xs">{privacyError}</p>}
     <SettingRow icon={Headphones} title="Support & copyright" description="Get help or send a copyright request" to="/support" onClick={onClose} />
     <SettingRow icon={Lightbulb} title="Ideas & suggestions" to="/suggestions" onClick={onClose} />
     <SettingRow icon={Shield} title="Privacy" to="/privacy" onClick={onClose} />
     <SettingRow icon={FileText} title="Terms & community" to="/terms" onClick={onClose} />
    </SettingGroup>
    {safety.own.length > 0 && <SettingGroup title="Blocked accounts">{safety.own.map((row, i) => <SettingRow key={row.id} icon={Shield} title={"Blocked account " + (i + 1)} description="This account can’t interact with you."><button type="button" disabled={!!unblocking || loggingOut} className="min-h-11 px-3 rounded-full border text-xs font-semibold disabled:opacity-50 shrink-0" onClick={() => unblock(row)}>{unblocking === row.id ? "Unblocking…" : "Unblock"}</button></SettingRow>)}</SettingGroup>}
    <SettingGroup title="Account">
     {user && <>
      <SettingRow icon={LogIn} title="Existing account" description="Add a PUBLIC account or switch between accounts" disabled={loggingOut || !!switching || privacyBusy || !!unblocking} onClick={() => {setAccounts(listAccounts());setAccountError("");setAccountsOpen(open => !open);}} />
      {accountsOpen && <div className="space-y-2 px-4 py-3">
       <p className="px-2 py-1 text-sm text-muted-foreground">Signed in as <strong className="text-foreground">{user.display_name || user.full_name || user.email || "PUBLIC listener"}</strong></p>
       {accounts.filter(account => account.id !== user.id).map(account => (
        <button key={account.id} type="button" className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-2 text-left text-sm font-semibold hover:bg-foreground/5 disabled:opacity-50" disabled={!!switching || loggingOut || privacyBusy || !!unblocking} onClick={() => switchAccount(account.id)}>
         <span className="min-w-0"><span className="block truncate">{account.name}</span>{account.email && account.email !== account.name && <span className="block truncate text-xs font-normal text-muted-foreground">{account.email}</span>}</span>
         {switching === account.id ? <Loader2 size={16} className="shrink-0 animate-spin" /> : <ChevronRight size={16} className="shrink-0" />}
        </button>
       ))}
       <button type="button" className="min-h-11 rounded-full border border-border px-4 text-sm font-semibold disabled:opacity-50" disabled={!!switching || loggingOut || privacyBusy || !!unblocking} onClick={addAccount}>Add existing account</button>
       {accountError && <p role="alert" className="px-2 text-sm text-muted-foreground">{accountError}</p>}
      </div>}
     </>}
     <SettingRow icon={loggingOut ? Loader2 : LogOut} title={loggingOut ? "Signing out…" : "Log out"} description={accounts.length ? "Sign out and clear remembered accounts in this tab" : "Sign out on this device"} disabled={loggingOut || !!switching || !!saving || !!unblocking} onClick={endSession} />
     <SettingRow icon={Trash2} title="Delete account" description="Permanently remove your profile and uploads" danger disabled={loggingOut || !!switching || !!saving || !!unblocking} onClick={() => {onClose();onDeleteAccount();}} />
    </SettingGroup>
    <p className="text-center text-[11px] tracking-[.18em] text-muted-foreground/60 font-semibold hidden">PUBLIC.</p>
    </>}
   </div>
  </div>
 </div>;
  return typeof document !== "undefined" ? createPortal(dialog, document.body) : dialog;
}