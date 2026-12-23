import AutoRecover from "@/components/AutoRecover";
import "./settings-panel.css";
import {withReadTimeout} from "@/lib/readTimeout";

import usePlaybackAppearance from '@/hooks/usePlaybackAppearance';
import {BrandMark} from '@/components/Logo';
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { usePlayer } from "@/context/PlayerContext";
import { Orbit, AudioLines, X, Lightbulb, GitMerge, Trash2, ChevronRight, Sparkles, BarChart3, Loader2, LogIn, LogOut, Sun, Moon, Shield, Headphones, FileText } from "lucide-react";
import { reportActionError } from "@/lib/actionError";
import ThemeToggle from "@/components/ThemeToggle";
import { useAuth } from "@/lib/AuthContext";
import { clearPersonalData } from "@/lib/clearPersonalData";
import { useSafety } from "@/context/SafetyContext";
import { onboardingComplete } from "@/lib/onboardingModel";
import { base44 } from "@/api/base44Client";
import AccountPicker from "@/components/profile/AccountPicker";
import { forgetAccounts, listAccounts } from "@/lib/accountSessions";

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
  return <section data-settings-section={title} className="space-y-2"><h3 tabIndex={-1} className="px-2 text-[11px] font-semibold uppercase tracking-[.12em] text-muted-foreground">{title}</h3><div className="pm-settings-card rounded-2xl overflow-hidden">{children}</div></section>;
}
/** @param {any} props */
export default function SettingsSheet({ onClose, onDeleteAccount }) {
  const player = usePlayer();
  const appearance=usePlaybackAppearance();
  const safety = useSafety(),{ user } = useAuth();
  const artist=user?.creator_role==="artist";
  const [saving] = useState("");const [unblocking,setUnblocking]=useState(""),[loggingOut,setLoggingOut]=useState(false);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const accountRow = useRef(null);
  const groups = useRef(null);
  const [privacyAttempt, retryPrivacy] = useState(0);
  const [current,setCurrent]=useState("Listening & appearance");
  useEffect(()=>{
    const root=groups.current;
    if(!root)return;
    const sections=Array.from(root.querySelectorAll("[data-settings-section]"));
    let frame=0;
    function measure(){
      frame=0;
      const line=root.getBoundingClientRect().top+36;
      let active=sections[0];
      for(const section of sections){
        if(section.getBoundingClientRect().top>line)break;
        active=section;
      }
      if(root.scrollTop>0 && root.scrollHeight-root.clientHeight-root.scrollTop<2)active=sections.at(-1);
      const title=active?.dataset.settingsSection;
      setCurrent(title==="Blocked accounts"?"Help & privacy":title);
    }
    function refresh(){if(!frame)frame=requestAnimationFrame(measure)}
    refresh();
    root.addEventListener("scroll",refresh,{passive:true});
    const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(refresh);
    sections.forEach(section=>observer?.observe(section));
    return ()=>{cancelAnimationFrame(frame);observer?.disconnect();root.removeEventListener("scroll",refresh)};
  },[user?.role,safety.own.length]);
  const shortcuts = [
    ["Listening", "Listening & appearance"],
    ...(user?.role === "admin" ? [] : [["Creator", "Creator"]]),
    ["Privacy", "Help & privacy"],
    ["Account", "Account"],
  ];
  function jumpTo(title) {
    const section = Array.from(groups.current.querySelectorAll("[data-settings-section]"))
      .find(node => node.dataset.settingsSection === title);
    if (!section) return;
    section.querySelector("h3")?.focus({preventScroll:true});
    section.scrollIntoView({block:"start", behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
  }
  const lock=useRef(false),logoutLock=useRef(false),blockedLock=useRef(false);
  const [privacy,setPrivacy]=useState(null);
  const privateProfile=privacy?.owner===user?.id ? privacy?.value??null : null;
  const privacyVersion=useRef(0);
  const [privacyBusy,setPrivacyBusy]=useState(false),[privacyError,setPrivacyError]=useState("");
  async function ownProfiles(){
    const page=await withReadTimeout(base44.entities.PublicProfile.filter({user_id:user.id,visible:true},"-updated_date",100),12000);
    const rows=Array.isArray(page)?page:page?.items;
    if(!rows?.length||rows.length>=100||rows.some(row=>!row.id||row.user_id!==user.id))throw Error("Profile unavailable");
    return rows;
  }
  async function savePrivacy(enabled){
    if(lock.current||logoutLock.current||privateProfile===null)return;
    const request=++privacyVersion.current;
    lock.current=true;setPrivacyBusy(true);setPrivacyError("");
    try{
      const rows=await ownProfiles();
      if(request!==privacyVersion.current)return;
      for(const row of rows){
        if(request!==privacyVersion.current)return;
        if(row.profile_private!==enabled)await base44.entities.PublicProfile.update(row.id,{profile_private:enabled});
      }
      const saved=await ownProfiles();
      if(saved.some(row=>row.profile_private!==enabled))throw Error("Privacy update failed.");
      if(request!==privacyVersion.current)return;
      setPrivacy({owner:user?.id,value:enabled});
      window.dispatchEvent(new Event("profiles:changed"));
    }catch{
      if(request===privacyVersion.current){
        setPrivacy(null);setPrivacyError("Couldn’t confirm your change. Checking your profile…");
      }
    }
    finally{lock.current=false;setPrivacyBusy(false);}
  }
  useEffect(()=>{
    let active=true;
    setPrivacy(null);setPrivacyError("");
    if(!user?.id)return;
    ownProfiles().then(rows=>{
      const value=rows.every(row=>row.profile_private===true);
      if(active)setPrivacy({owner:user.id,value});
    }).catch(error=>{
      if(!active)return;
      const status=error?.response?.status??error?.status;
      setPrivacyError(status===404?"Your profile is unavailable.":status===401?"Sign in again to check privacy.":status===408?"The privacy check timed out.":"Privacy is temporarily unavailable. Checking automatically…");
    });
    return()=>{active=false;privacyVersion.current++;};
  },[user?.id, privacyAttempt]);

  useEffect(()=>{const previous=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.body.style.overflow=previous;};},[]);
  async function endSession() {
    if (logoutLock.current || lock.current || blockedLock.current) return;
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

  async function unblock(row) {
    if (blockedLock.current || logoutLock.current) return;
    blockedLock.current = true;setUnblocking(row.id);
    try {await base44.functions.invoke("safety", { action: "block", user_id: row.blocked_user_id, blocked: false });await safety.reload();window.dispatchEvent(new Event("catalog:invalidate"));}
    catch (error) {reportActionError(error, "Couldn’t unblock this account.");} finally
    {blockedLock.current = false;setUnblocking("");}
  }
  const dialog = <div role="dialog" aria-modal="true" aria-label="Settings" data-public-dialog tabIndex={-1} onKeyDown={(e) => {if (e.key === "Escape" && e.target instanceof Node && e.currentTarget.contains(e.target)) {e.stopPropagation();onClose();}}} className="profile-settings-dialog fixed inset-0 z-[80] flex items-end md:items-center justify-center md:p-5">
  <div className="absolute inset-0 bg-black/55 backdrop-blur-md" onClick={onClose} />
  <div className="profile-settings-panel relative w-full md:max-w-lg max-h-[92dvh] md:max-h-[86dvh] flex flex-col bg-background text-foreground border border-border/70 rounded-t-[28px] md:rounded-[28px] shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 duration-200">
   <header className="shrink-0 px-4 pt-3 pb-2 border-b border-border/60 bg-background">
    <div aria-hidden="true" className="md:hidden mx-auto w-9 h-1 rounded-full bg-foreground/20 mb-1" />
    <div className="flex justify-between items-center gap-3"><h2 className="text-2xl font-bold tracking-tight">Settings</h2><button type="button" onClick={onClose} className="w-11 h-11 rounded-full bg-foreground/[0.06] grid place-items-center hover:bg-foreground/10 shrink-0" aria-label="Close settings"><X size={20} /></button></div>
   <nav className="pm-settings-jumps" aria-label="Settings sections">
      {shortcuts.map(([label, title]) => <button type="button" key={title} aria-current={current===title?"location":undefined} onClick={() => jumpTo(title)}>{label}</button>)}
    </nav>
   </header>
   <div ref={groups} className="profile-settings-groups min-h-0 overflow-y-auto overscroll-contain px-4 md:px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-6">
    <SettingGroup title="Listening & appearance">
     {player.nativeAudioMode&&<p className="px-4 text-xs text-muted-foreground" role="status">Standard audio is enabled for playback reliability. Sound effects and overlapping transitions are paused. On iPhone, use your device volume controls.</p>}
     {user && !onboardingComplete(user) && <SettingRow icon={Sparkles} title={<>Finish setting up <BrandMark/></>} description="Your taste, people and profile colors" onClick={() => {onClose();window.dispatchEvent(new Event("onboarding:open"));}} />}
     <div>
      <SettingRow icon={AudioLines} title="PURE" description={player.pureSuspended && player.pure?.enabled ? "Paused while casting" : "Automatically adjusts your sound."}>
       <SettingSwitch label="PURE" checked={player.pure?.enabled === true} busy={player.nativeAudioMode} onChange={player.setPureEnabled} />
      </SettingRow>
      {player.pureError && <p role="status" className="px-4 pb-3 text-xs text-muted-foreground">{player.pureError}</p>}
     </div>

     <div>
      <SettingRow icon={Orbit} title={<>Flow{appearance.hiddenPalette && appearance.wanted && <span className="pm-paused">Paused</span>}</>} description={appearance.hiddenPalette?(appearance.wanted?"Resumes with a standard palette.":"Available with a standard palette."):"Moving colors on the player and TV."}>
       <SettingSwitch label={appearance.hiddenPalette?"Flow preference for standard palettes":"Flow"} checked={appearance.wanted} busy={appearance.flowSaving} showSpinner={false} onChange={appearance.setFlow}/>
      </SettingRow>
      {appearance.flowError&&<div className="px-4 pb-3 text-xs text-muted-foreground" role="status">{appearance.flowError}<AutoRecover scope="flow" run={appearance.retryFlow}/></div>}
     </div>
     <SettingRow icon={Lightbulb} title="Replay player tips" description="Show gesture hints again." onClick={()=>{window.dispatchEvent(new Event('public:player-tips-replay'));onClose();}}/>
     <SettingRow icon={GitMerge} title="Song transitions" description="Crossfade and gapless playback" to="/settings/transitions" onClick={onClose} />
     <ThemeToggle accountId={user?.id} renderTrigger={(props, dark) => (
       <button {...props} role="switch" aria-label="Appearance" aria-checked={dark}
         className="flex w-full min-h-[64px] touch-pan-y select-none items-center gap-3 px-4 py-3 text-left [-webkit-touch-callout:none]">
         <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-foreground/[0.06]">{dark ? <Moon size={18} /> : <Sun size={18} />}</span>
         <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Appearance</span>
           <span className="block text-xs text-muted-foreground">{dark ? "Dark mode · Hold for palettes" : "Light mode · Hold for palettes"}</span></span>
         <span aria-hidden="true" className={"relative mx-1 h-7 w-12 shrink-0 rounded-full " + (dark ? "bg-foreground" : "bg-foreground/20")}>
           <span className={"absolute left-1 top-1 h-5 w-5 rounded-full bg-background shadow-sm transition-transform " + (dark ? "translate-x-5" : "")} />
         </span>
       </button>
     )} />
    </SettingGroup>
    {user?.role !== "admin" && <SettingGroup title="Creator">
     {artist && <SettingRow icon={BarChart3} title="Artist dashboard" description="Plays, likes and followers" to="/artist-dashboard" onClick={onClose} />}
    </SettingGroup>}
    <SettingGroup title="Help & privacy">
     <SettingRow icon={Shield} title="Private profile" description={privateProfile===null ?
       <span role="status">{privacyError||"Checking your current setting…"}</span> :
       privateProfile ? "Only you can see your full profile." : "Turn on to keep your full profile private."}>
       {privateProfile!==null ?
         <SettingSwitch label="Private profile" checked={privateProfile} onChange={savePrivacy} busy={privacyBusy}/> :
         privacyError ? <AutoRecover scope="privacy" run={()=>retryPrivacy(n=>n+1)}/> :
         <span aria-hidden="true" className="w-12 h-1 rounded-full bg-foreground/10"/>}
     </SettingRow>
     <SettingRow icon={Headphones} title="Support & copyright" description="Get help or send a copyright request" to="/support" onClick={onClose} />
     <SettingRow icon={Lightbulb} title="Ideas & suggestions" to="/suggestions" onClick={onClose} />
     <SettingRow icon={Shield} title="Privacy" to="/privacy" onClick={onClose} />
     <SettingRow icon={FileText} title="Terms & community" to="/terms" onClick={onClose} />
    </SettingGroup>
    {safety.own.length > 0 && <SettingGroup title="Blocked accounts">{safety.own.map((row, i) => <SettingRow key={row.id} icon={Shield} title={"Blocked account " + (i + 1)} description="This account can’t interact with you."><button type="button" disabled={!!unblocking || loggingOut} className="min-h-11 px-3 rounded-full border text-xs font-semibold disabled:opacity-50 shrink-0" onClick={() => unblock(row)}>{unblocking === row.id ? "Unblocking…" : "Unblock"}</button></SettingRow>)}</SettingGroup>}
    <SettingGroup title="Account">
     {user && <div ref={accountRow}><SettingRow icon={LogIn} title="Switch or add account" description="Choose an account or add another" disabled={loggingOut || privacyBusy || !!unblocking} onClick={() => setAccountsOpen(true)} /></div>}
     <SettingRow icon={loggingOut ? Loader2 : LogOut} title={loggingOut ? "Signing out…" : "Log out"} description={listAccounts().length ? "Sign out and clear remembered accounts in this browser" : "Sign out on this device"} disabled={loggingOut || !!saving || !!unblocking} onClick={endSession} />
     <SettingRow icon={Trash2} title="Delete account" description="Permanently remove your profile and uploads" danger disabled={loggingOut || !!saving || !!unblocking} onClick={() => {onClose();onDeleteAccount();}} />
    </SettingGroup>
    <p className="text-center text-[11px] tracking-[.18em] text-muted-foreground/60 font-semibold hidden"><BrandMark/></p>
   </div>
  </div>
 </div>;
  if (accountsOpen && user) {
    return <AccountPicker user={user} onClose={() => setAccountsOpen(false)} restoreFocus={() => accountRow.current?.querySelector("button")?.focus()} />;
  }
  return typeof document !== "undefined" ? createPortal(dialog, document.body) : dialog;
}