import {sendTrack, sendTrackError} from "@/lib/sendTrack";
import {useSafety} from "@/context/SafetyContext";
import {searchPeople} from "@/lib/globalSearch";
import { useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { base44, notificationSendDatabase } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Search, X, Send, Check, Loader2, Music, ChevronLeft } from "lucide-react";
import Avatar from "@/components/Avatar";
import { Image } from "@/components/ui/image";
import { readAllPages } from "@/lib/readPages";
import { getUsersByIds } from "@/lib/userLookup";


const MIN_QUERY = 2;

function nameOf(person) {
  return person?.display_name || person?.full_name || "them";
}
function friendsLabel(count) {
  return count === 1 ? "1 friend" : `${count} friends`;
}

/**
 * Sends a track to one or more listeners. There is no chat here — the song is
 * delivered as a notification, so each recipient finds it in their feed and can
 * play it straight from there.
 *
 * Two steps on purpose: pick the friends, then write the note and send. The note
 * belongs to the send, so it is asked for at the moment of sending rather than
 * sitting above the search where it is easy to walk straight past.
 */
/** @param {any} props */
export default function SendTrackModal({ track, onClose, initialQuery = "", onSent }) {
  const { user } = useAuth();
  const { blocked } = useSafety();
  useEffect(()=>{const previous=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.body.style.overflow=previous;};},[]);
  const request=useRef(0);
  const alive=useRef(true),seed=useRef("");
  seed.current=[user?.id,track?.id].join(":");
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;request.current++;};},[]);
  const [query, setQuery] = useState(initialQuery);
  const [retry,setRetry]=useState(0);
  const [searchFailed,setSearchFailed]=useState(false);
  const sendingRef=useRef(false),attempts=useRef({});
  const [sendError,setSendError]=useState("");
  const [results, setResults] = useState([]);
  const [followingPeople, setFollowingPeople] = useState([]);
  const [followingLoading, setFollowingLoading] = useState(true);
  const [followingFailed, setFollowingFailed] = useState(false);
  const [followingRetry, setFollowingRetry] = useState(0);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState([]);
  const [step, setStep] = useState("people");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setFollowingPeople([]);
    if (!user?.id) {
      setFollowingLoading(false);
      setFollowingFailed(false);
      return () => { cancelled = true; };
    }
    setFollowingLoading(true);
    setFollowingFailed(false);
    readAllPages((options) => base44.entities.Follow.filter({ follower_id: user.id }, { sort: "-created_date", ...options }))
      .then(async (follows) => {
        const ids = [...new Set(follows.map((row) => row.following_id).filter((id) => id && id !== user.id))];
        const people = ids.length ? await getUsersByIds(ids) : [];
        if (!cancelled) setFollowingPeople(people);
      })
      .catch(() => { if (!cancelled) setFollowingFailed(true); })
      .finally(() => { if (!cancelled) setFollowingLoading(false); });
    return () => { cancelled = true; };
  }, [user?.id, followingRetry]);

  useEffect(() => {
    const id=++request.current;setSearchFailed(false);
    const q = query.trim().toLowerCase().replace(/^@/, "");
    setResults([]);
    if (q.length < MIN_QUERY || !user?.id) {
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const response = await searchPeople(q);
        if (id === request.current) setResults(response?.data?.results || []);
      } catch {
        if (id === request.current) setSearchFailed(true);
      } finally {
        if (id === request.current) setSearching(false);
      }
    }, 300);
    return () => { request.current++; clearTimeout(timer); };
  }, [query, retry, user?.id]);

  const term = query.trim().toLowerCase().replace(/^@/, "");
  const eligible = (person) => person?.id && person.id !== user?.id && !blocked.has(person.id);
  const following = followingPeople.filter(eligible);
  const localMatches = following.filter((person) =>
    [person.display_name, person.full_name, person.username].some((value) => String(value || "").toLowerCase().includes(term))
  );
  const visibleResults = [...new Map([...results.filter(eligible), ...localMatches].map((person) => [person.id, person])).values()];
  const pickedIds = new Set(picked.map((person) => person.id));

  useEffect(()=>{setPicked([]);setStep("people");setSent(null);setNote("");setQuery(initialQuery);setResults([]);setSendError("");attempts.current={};},[track?.id,user?.id,initialQuery]);

  if (!track) return null;

  function toggle(person) {
    if (sending || !eligible(person)) return;
    setSendError("");
    setPicked((current) => current.some((row) => row.id === person.id)
      ? current.filter((row) => row.id !== person.id)
      : [...current, person]);
  }

  // A stable id per recipient keeps a retry from delivering the same song twice.
  function requestIdFor(person, message) {
    const signature = JSON.stringify([user.id, track.id, person.id, message]);
    if (attempts.current[person.id]?.signature !== signature) attempts.current[person.id] = { signature, id: crypto.randomUUID() };
    return attempts.current[person.id].id;
  }

  const send = async () => {
    const people = picked.filter(eligible);
    if (!people.length || !user?.id || sendingRef.current) return;
    sendingRef.current=true;setSending(true);setSendError("");
    const started=seed.current,message=note.trim(),delivered=[],failed=[];
    let failure="";
    for (const person of people) {
      if (!alive.current || seed.current !== started) break;
      try {
        await sendTrack(notificationSendDatabase,{userId:user.id,recipientId:person.id,trackId:track.id,note:message,requestId:requestIdFor(person,message),isCurrent:()=>alive.current&&seed.current===started});
        delivered.push(person);
      } catch(error) {
        failed.push(person);
        if (!failure) failure = sendTrackError(error);
      }
    }
    sendingRef.current=false;
    if (!alive.current || seed.current !== started) return;
    setSending(false);
    if (delivered.length) window.dispatchEvent(new Event("notifications:changed"));
    if (failed.length) {
      setPicked(failed);
      setStep("note");
      setSendError(delivered.length ? `Sent to ${friendsLabel(delivered.length)}. ${failure}` : failure);
      if (delivered.length) window.base44NativeBridge?.haptics?.notification('warning');
      return;
    }
    setSent({people:delivered,note:message});
    setPicked([]);
    setStep("sent");
    window.base44NativeBridge?.haptics?.notification('success');
    onSent?.(delivered);
  };

  const sendElsewhere = () => {
    setSent(null);
    setPicked([]);
    setStep("people");
    setNote("");
    setQuery("");
    setResults([]);
    setSendError("");attempts.current={};
  };

  const dismiss=()=>{if(!sendingRef.current)onClose();};
  const title = step === "sent" ? "Sent" : step === "note" ? "Add a note" : "Send to friends";
  const subtitle = step === "sent"
    ? "It is in their notifications, ready to play."
    : step === "note"
      ? "Your note travels with the song, right under it."
      : "Pick one or more listeners. It lands in their notifications, ready to play.";
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Send song to friends" data-public-dialog tabIndex={-1} onKeyDown={event=>{if(event.key==="Escape"){event.stopPropagation();dismiss();}}} className="fixed inset-0 z-[110] flex items-end md:items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={dismiss} />
      <div
        className="relative w-full md:max-w-md bg-card border rounded-t-3xl md:rounded-3xl p-5 max-h-[85dvh] flex flex-col overflow-y-auto overscroll-contain"
        style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
      >
        <div className="md:hidden w-10 h-1 bg-foreground/20 rounded-full mx-auto mb-4" />

        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold tracking-tight">{title}</h2>
            <p className="text-xs text-foreground/50 mt-0.5">{subtitle}</p>
          </div>
          <button onClick={dismiss} disabled={sending} className="p-2 rounded-full hover:bg-foreground/10 shrink-0 disabled:opacity-50" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-foreground/[0.04] mb-3">
          <div className="w-11 h-11 rounded-xl overflow-hidden bg-foreground/10 shrink-0 grid place-items-center">
            {track.cover_art_url ? (
              <Image src={track.cover_art_url} fittingType="fill" alt="" className="w-full h-full" />
            ) : (
              <Music size={16} className="text-foreground/40" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">{track.title}</div>
            <div className="text-xs text-foreground/50 truncate">
              {track.artist || track.uploader_name || "Unknown"}
            </div>
          </div>
        </div>

        {step !== "sent" && (searchFailed||followingFailed)&&<button type="button" onClick={()=>{if(followingFailed)setFollowingRetry(n=>n+1);if(searchFailed)setRetry(n=>n+1);}} className="text-sm underline p-3">{searching||followingLoading?"Loading people…":"Refresh people"}</button>}
        {step === "sent" ? (
          <div className="flex-1 flex flex-col items-center justify-center py-6 text-center">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 grid place-items-center mb-3">
              <Check size={22} className="text-emerald-600" />
            </div>
            <p className="text-sm font-semibold">Sent to {friendsLabel(sent.people.length)}</p>
            <p className="mt-1 text-xs text-foreground/60 break-words max-w-[18rem]">{sent.people.map(nameOf).join(", ")}</p>
            {sent.note && (
              <p className="mt-2 text-xs italic text-foreground/70 break-words max-w-[16rem]">
                "{sent.note}"
              </p>
            )}
          </div>
        ) : step === "note" ? (
          <div className="flex-1 flex flex-col">
            <div className="flex items-start gap-3 p-2.5 rounded-2xl bg-foreground/[0.04] mb-3">
              <div className="flex -space-x-2 shrink-0 pt-1">
                {picked.slice(0, 4).map((person) => <span key={person.id} className="rounded-full ring-2 ring-card"><Avatar user={person} size={28} /></span>)}
              </div>
              <div className="flex-1 min-w-0">
                <span className="block text-sm font-semibold truncate">To {friendsLabel(picked.length)}</span>
                <span className="block text-xs text-foreground/50 truncate">{picked.map(nameOf).join(", ")}</span>
              </div>
              <button
                disabled={sending}
                onClick={() => {setStep("people");setSendError("");}}
                className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground transition shrink-0"
              >
                <ChevronLeft size={14} /> Change
              </button>
            </div>

            <textarea
              autoFocus
              rows={3}
              aria-label="Optional note" disabled={sending}
              value={note}
              onChange={(e) => {setNote(e.target.value);setSendError("");}}
              maxLength={200}
              placeholder="Add a note (optional)"
              className="w-full px-3.5 py-3 rounded-2xl bg-foreground/[0.05] border border-transparent focus:border-border focus:outline-none text-sm resize-none"
            />
          </div>
        ) : (
          <>
            <div className="relative mb-3">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-foreground/40" />
              <input
                aria-label="Search friends"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search friends by name…"
                className="w-full pl-10 pr-3 py-3 rounded-2xl bg-foreground/[0.05] border border-transparent focus:border-border focus:outline-none text-sm"
              />
            </div>

            {picked.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-3" role="group" aria-label="Selected friends">
                {picked.map((person) => (
                  <button key={person.id} type="button" disabled={sending} onClick={() => toggle(person)} className="inline-flex items-center gap-1.5 rounded-full bg-foreground/[0.07] py-1 pl-1 pr-2 text-xs font-semibold">
                    <Avatar user={person} size={22} />
                    <span className="max-w-[8rem] truncate">{nameOf(person)}</span>
                    <X size={13} className="text-foreground/50" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto overscroll-contain -mx-1 px-1 min-h-[7rem]">
              {searching && !localMatches.length ? (
                <div className="grid place-items-center py-8">
                  <Loader2 size={18} className="animate-spin text-foreground/40" />
                </div>
              ) : term.length < MIN_QUERY ? (
                followingLoading ? (
                  <div className="grid place-items-center py-8"><Loader2 size={18} className="animate-spin text-foreground/40" /></div>
                ) : localMatches.length ? (
                  <div className="space-y-1">
                    <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-foreground/40">People you follow</p>
                    {localMatches.map((person)=>(
                      <button key={person.id} type="button" aria-pressed={pickedIds.has(person.id)} onClick={()=>toggle(person)} className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-foreground/[0.04] transition text-left">
                        <Avatar user={person} size={40} />
                        <span className="flex-1 min-w-0 text-sm font-semibold truncate">{nameOf(person)}</span>
                        {pickedIds.has(person.id) ? <Check size={15} className="text-foreground" /> : <Send size={15} className="text-foreground/40" />}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-center text-xs text-foreground/50 py-8 px-4">
                    {followingFailed ? "Couldn’t load people you follow. Tap Refresh people to try again." : "Type at least two letters to search all PUBLIC listeners."}
                  </p>
                )
              ) : visibleResults.length === 0 && searchFailed ? (
                <p className="text-center text-xs text-foreground/50 py-8 px-4">
                  Search couldn’t load. Tap Refresh people to retry.
                </p>
              ) : visibleResults.length === 0 ? (
                <p className="text-center text-xs text-foreground/50 py-8 px-4">
                  No one matches that name.
                </p>
              ) : (
                <div className="space-y-1">
                  {visibleResults.map((person) => (
                    <button
                      type="button"
                      key={person.id}
                      aria-pressed={pickedIds.has(person.id)}
                      onClick={() => toggle(person)}
                      className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-foreground/[0.04] transition text-left"
                    >
                      <Avatar user={person} size={40} />
                      <span className="flex-1 min-w-0 text-sm font-semibold truncate">{nameOf(person)}</span>
                      {pickedIds.has(person.id) ? <Check size={15} className="text-foreground" /> : <Send size={15} className="text-foreground/40" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {sendError&&<p className="mt-3 text-sm text-destructive" role="alert">{sendError}</p>}
        {step === "sent" ? (
          <div className="mt-3 space-y-2">
            <button
              onClick={onClose}
              className="w-full py-3 rounded-2xl bg-foreground text-background text-sm font-bold active:scale-[0.99] transition"
            >
              Done
            </button>
            <button
              onClick={sendElsewhere}
              className="w-full py-3 rounded-2xl bg-foreground/[0.06] text-sm font-semibold active:scale-[0.99] transition"
            >
              Send to someone else
            </button>
          </div>
        ) : step === "note" ? (
          <button
            onClick={send}
            disabled={sending || !picked.length}
            className="mt-3 w-full py-3 rounded-2xl bg-foreground text-background text-sm font-bold active:scale-[0.99] transition disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
            {sending ? "Confirming delivery…" : sendError ? "Retry send" : `Send to ${friendsLabel(picked.length)}`}
          </button>
        ) : picked.length ? (
          <button
            onClick={() => {setSendError("");setStep("note");}}
            disabled={sending}
            className="mt-3 w-full py-3 rounded-2xl bg-foreground text-background text-sm font-bold active:scale-[0.99] transition disabled:opacity-60"
          >
            Next · {friendsLabel(picked.length)}
          </button>
        ) : (
          <button
            onClick={onClose}
            className="mt-3 w-full py-3 rounded-2xl bg-foreground text-background text-sm font-bold active:scale-[0.99] transition"
          >
            Done
          </button>
        )}
      </div>
    </div>,
    document.body
  );
}