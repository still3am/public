import {BrandMark} from '@/components/Logo';
import { Link } from "react-router-dom";
import {noteMomentPath} from "@/lib/homeUpdates";
import ReelAvatar from '@/components/moments/ReelAvatar';
import Avatar from "@/components/Avatar";
import OverflowText from "@/components/OverflowText";
import { useEffect, useRef, useState } from "react";
import "./public-notes.css";
import "./notes-studio.css";
import "./note-reel.css";
import { FREE_SOCIAL_CAPTIONS, isFreeSocialCaption } from "../../../base44/shared/freeSocialCaption.js";
import MomentFormatArt from '@/components/moments/MomentFormatArt';
import {ReelDiscussion,ReelMenu,ReelPlayback,ReelShare} from '@/components/moments/ReelActions';
import ReelSongOptions from '@/components/moments/ReelSongOptions';
import ReelOverlay from '@/components/moments/ReelOverlay';
import { base44, publicNoteDatabase } from "@/api/base44Client";
import { requestPublicNote, savePublicNote, publicNoteError } from "@/lib/publicNoteActions";
import { useAuth } from "@/lib/AuthContext";
import { useNotePreview } from "@/hooks/useNotePreview";
import { useCoverUrl } from "@/hooks/useCoverUrl";
import { useCoverPalette } from "@/hooks/useCoverPalette";
import MotionGradient from "@/components/MotionGradient";
import NoteEmojiPicker from "./NoteEmojiPicker";
import NoteReactions from "./NoteReactions";
import TrackPickerSheet from "@/components/profile/TrackPickerSheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Image as ImageIcon, Music2, RotateCcw, Plus, Play, Pause, Loader2, Flag } from "lucide-react";

async function request(action, args) {
  return requestPublicNote(base44, action, args, publicNoteDatabase);
}
function Cover({ url }) {
  const source = useCoverUrl(url);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [source]);
  return source && !failed ? <img src={source} alt="" onError={() => setFailed(true)} /> : <ImageIcon size={18} />;
}
function SongNoteContent({track,caption}) {
  return <span className="public-note-song-content"><span className="public-note-mini-cover"><Cover url={track.cover_art_url} /></span><span className="public-note-mini-meta"><strong><OverflowText text={track.title}/></strong><small><OverflowText text={track.artist || track.uploader_name || "PUBLIC artist"}/></small>{caption && <span>{caption}</span>}</span></span>;
}
function bubbleInk(colors) {
  const values=colors.filter(color=>/^#[0-9a-f]{6}$/i.test(color)).slice(0,3);
  const light=values.length?values.reduce((sum,color)=>sum+[.299,.587,.114].reduce((n,weight,i)=>n+weight*parseInt(color.slice(1+i*2,3+i*2),16),0),0)/values.length:110;
  return light>150?"#111111":"#ffffff";
}
export default function PublicNotes({ profileId, isOwn, active = true, userTracks = [], presentation = "avatar", onView = undefined, homeNote = undefined, onComposerClose = undefined, onEdit = undefined, reelAuthor = undefined, onDiscuss = undefined, onShare = undefined, onReport = undefined, onBlock = undefined, onUseSong = undefined, heartRequest = 0, selected = active, muted = false, onMute = undefined }) {
  const { user } = useAuth();
  const [loadedNote, setNote] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const note = homeNote === undefined ? loadedNote : homeNote;
  const fromHome = homeNote !== undefined;
  const reel = presentation === "moment-reel", inline = reel || presentation === "home-inline", composeOnly = presentation === "home-compose";
  const showAvatar = !inline && !composeOnly;
  const [editing, setEditing] = useState(false), [picker, setPicker] = useState(false), [draft, setDraft] = useState(null), [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false), [now, setNow] = useState(Date.now());
  const [viewing, setViewing] = useState(false);
  const [appearance, setAppearance] = useState("cover_flow");
  const [playbackError, setPlaybackError] = useState("");
  const [emoji,setEmoji]=useState(""),[emojiOpen,setEmojiOpen]=useState(false);
  const [draftPlaybackError,setDraftPlaybackError]=useState("");
  const [reactionRequest,setReactionRequest]=useState(0);
  const preview=useNotePreview({muted:reel?muted:undefined,active:active&&(viewing||inline||editing)&&(!(viewing||inline)||!!(note&&Date.parse(note.expires_at)>now)),accountId:user?.id,scope:profileId});
  const emojiTrigger = useRef(null);
  const editingRef = useRef(false), playLock = useRef(false), noteRef = useRef(null);
  editingRef.current = editing; noteRef.current = note;
  const version = useRef(0), lock = useRef(false), alive = useRef(true);
  const cover = useCoverUrl(note?.track?.cover_art_url), { colors } = useCoverPalette(cover);
  const noteRun=useRef(0),noteLock=useRef(0),autoState=useRef({key:null,manualPause:false});
  const playbackRef=useRef(null);
  const noteKey=note?.track?.id?[profileId,note.id,note.expires_at,note.track.id].join(':'):null;
  playbackRef.current={preview,note,active,selected,noteKey};
  const draftCover = useCoverUrl(draft?.cover_art_url), { colors: draftColors } = useCoverPalette(draftCover);
  const valid = note && Date.parse(note.expires_at) > now;
  const flowColors = colors.length ? colors : ["#111111","#eeeeee","#555555"];
  const draftFlowColors = draftColors.length ? draftColors : ["#111111","#eeeeee","#555555"];
  useEffect(() => { alive.current = true; return () => { alive.current = false; version.current++; }; }, []);
  async function load() {
    if (!profileId || !user?.id || !active || lock.current || editingRef.current) { setLoading(false); return; }
    const current = ++version.current;
    setLoading(true); setError("");
    try {
      const saved = await request("readNote", [profileId]);
      if (saved && ((saved.track_id ? !saved.track?.id : !saved.caption?.trim()) || !Number.isFinite(Date.parse(saved.expires_at)))) throw Error("Invalid note");
      if (alive.current && current === version.current) { setNote(saved); setNow(Date.now()); }
    } catch { if (alive.current && current === version.current) setError("Couldn’t load this note."); }
    finally { if (alive.current && current === version.current) setLoading(false); }
  }
  useEffect(() => {
    if (fromHome) return;
    load();
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 30000);
    const refresh = () => { if (document.visibilityState === "visible") load(); };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { version.current++; clearInterval(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, user?.id, active, fromHome]);
  useEffect(() => {
    if (!active || !valid) setViewing(false);
    if (!active) { setEditing(false); setPicker(false); }
  }, [active, valid]);
  useEffect(() => {
    if (!active || !note?.expires_at) return;
    const remaining = Date.parse(note.expires_at) - Date.now();
    if (!Number.isFinite(remaining)) return;
    if (remaining <= 0) { setNow(Date.now()); return; }
    const timer = setTimeout(() => setNow(Date.now()), Math.min(remaining + 20, 2147483647));
    return () => clearTimeout(timer);
  }, [active, note?.expires_at]);
  async function playNote(ensurePlaying = false,automatic = false) {
    const current=playbackRef.current;
    if(!current?.note?.track||Date.parse(current.note.expires_at)<=Date.now()||reel&&(!current.active||!current.selected))return;
    if(noteLock.current){
      if(!reel||automatic)return;
      if(current.preview.loading){
        try{await current.preview.play(current.note.track,true,{playback_mode:'full',keepBlocked:true,reelSource:true,userGesture:true});}catch{/* The existing attempt owns the status. */}
        return;
      }
      // A timed-out browser play promise may never settle. The visible icon must still retry.
      noteRun.current++;noteLock.current=0;
    }
    const track=current.note.track;
    if(ensurePlaying&&current.preview.trackId===track.id&&current.preview.playing)return;
    if(reel&&!automatic){
      autoState.current={key:current.noteKey,manualPause:current.preview.trackId===track.id&&current.preview.playing};
    }
    const request=++noteRun.current;noteLock.current=request;
    const matching=()=>alive.current&&request===noteRun.current&&playbackRef.current.noteKey===current.noteKey&&(!reel||playbackRef.current.active);
    setPlaybackError('');
    try{await current.preview.play(track,ensurePlaying,{playback_mode:'full',...(reel?{keepBlocked:true,reelSource:true,userGesture:!automatic}:{})});}
    catch(error){
      if(!matching())return;
      if(!reel||error?.name!=='NotAllowedError')setPlaybackError('Couldn’t play this song. Check your connection and try again.');
    }finally{if(noteLock.current===request)noteLock.current=0;}
  }
  useEffect(()=>{
    if(!reel)return;
    if(!selected||autoState.current.key!==noteKey)autoState.current={key:noteKey,manualPause:false};
    if(!active||!selected||!noteKey||!user?.id||!valid)return;
    let live=true;
    function playVisible(){
      if(!live||document.hidden||autoState.current.manualPause)return;
      void playNote(true,true);
    }
    function visibility(){
      if(document.hidden){noteRun.current++;noteLock.current=0;playbackRef.current.preview.stop();}
      else playVisible();
    }
    playVisible();
    document.addEventListener('visibilitychange',visibility);
    return ()=>{
      live=false;noteRun.current++;noteLock.current=0;
      document.removeEventListener('visibilitychange',visibility);
      playbackRef.current.preview.stop();
    };
  },[reel,active,selected,noteKey,user?.id,!!valid]);
  async function viewNote() {
    if(!valid || Date.parse(note.expires_at)<=Date.now())return;
    onView?.();setPlaybackError("");setViewing(true);
    if(!isOwn && note.track)await playNote(true);
  }
  async function playDraft(restart = false) {
    if(!draft||playLock.current)return;
    playLock.current=true;setDraftPlaybackError("");
    try{await preview.play(draft,false,{playback_mode:"full",restart});}
    catch{if(alive.current)setDraftPlaybackError("Couldn’t preview this song. Try again.");}
    finally{playLock.current=false;}
  }
  function open() { setDraftPlaybackError(""); setEmoji(valid ? note.emoji || "" : ""); setEmojiOpen(false); setViewing(false); setDraft(valid ? note.track : null); setCaption(valid ? note.caption || "" : ""); setAppearance(valid && note.track ? note.appearance || "cover_flow" : "cover_flow"); setError(""); setEditing(true); }
  const opened=useRef(false);
  useEffect(()=>{
    if(composeOnly&&!loading&&!error&&!opened.current){opened.current=true;open();}
    // Opening a fresh Home composer waits once for the canonical profile Note.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[composeOnly,loading,error]);
  function closeEditor(){setEditing(false);setPicker(false);if(composeOnly)onComposerClose?.();}
  async function save(remove = false, songOnly = false) {
    if (lock.current || !isOwn || !user?.id || user.id !== profileId || (!remove && !draft && !caption.trim())) return;
    lock.current = true; version.current++; setBusy(true); setError("");
    try {
      const saved = remove ? await request("removeNote", [profileId]) : await savePublicNote(base44, profileId, { emoji, track_id: draft?.id || "", caption: songOnly ? "" : caption, appearance: draft ? appearance : "classic",playback_mode:"full" }, publicNoteDatabase);
      if (!remove && (!saved?.id || (saved.track_id ? !saved.track : !saved.caption?.trim()) || !saved.expires_at)) throw Error("Note not confirmed");
      if (alive.current) { setNote(remove ? null : saved); setNow(Date.now()); setEditing(false); }
      if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent("public-notes:changed", { detail: { userId: profileId, note: remove ? null : saved } }));
      if(composeOnly)onComposerClose?.();
    } catch (e) {
      if (alive.current) setError(publicNoteError(e, remove));
    } finally { lock.current = false; if (alive.current) { setBusy(false); setLoading(false); } }
  }
  if (!user?.id || (!isOwn && !valid && !(presentation === "popup" && (loading || error)))) return null;
  const playing = valid && preview.trackId === note.track_id && preview.playing;
  const viewerCorner = valid && (<div className="note-viewer-corner">
        {note.emoji&&<span className="note-viewer-corner-emoji" aria-label={"Note emoji "+note.emoji}>{note.emoji}</span>}
        <NoteReactions corner key={[user.id,note.id,note.expires_at].join(":")} profileId={profileId} note={note} canReact={!isOwn} active={active && (viewing || inline)}/>
      </div>);
  const noteBody=valid&&(<div className="note-viewer-scroll">
      <div className="note-viewer-card-frame">
      {!note.track&&viewerCorner}
      <div className="public-note-card">
        {note.track && <div className="public-note-art"><MotionGradient className="public-note-flow" colors={flowColors} motion={note.appearance === "cover_flow" ? "flow" : "still"} active={active && (viewing || inline)} /><div className="public-note-cover"><Cover url={note.track.cover_art_url} /></div>{viewerCorner}</div>}
        <div className="public-note-copy">{note.caption && <div className="public-note-bubble">{note.caption}</div>}{note.track && <><strong>{note.track.title}</strong><span>{note.track.artist || note.track.uploader_name}</span></>}</div>
        {note.track && <button type="button" className="public-note-play" aria-label={(playing ? "Pause " : "Play ") + note.track.title} onClick={() => playNote()}>{playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}</button>}
      </div>

      </div>
      {(playbackError||preview.error) && <p className="public-note-error" role="alert">{playbackError||preview.error}</p>}
      </div>);
  if(reel&&valid){
    const author=reelAuthor?.display_name||reelAuthor?.username||reelAuthor?.full_name||"PUBLIC listener";
    const credit=note.track?[note.track.artist||note.track.uploader_name,note.track.title].filter(Boolean).join(" · "):"";
    const caption=note.track?note.caption?.trim():"";
    return <div className="note-reel" data-content={note.track?"song":"text"} aria-label="PUBLIC Note">
      <div className="moment-media-wrap"><div className="moment-media">
        <MomentFormatArt post={{...note,moment_style:note.track?"artwork":"text-note"}} active={active} animate={!!note.track} emoji={note.emoji}/>
      </div></div>
      <ReelOverlay actionsLabel="Note actions" info={<>
        <div className="reel-creator">
          <div className="reel-author-details">
            <Link className="reel-author" to={'/profile/'+encodeURIComponent(profileId)}><ReelAvatar person={reelAuthor} emoji={note.track?note.emoji:undefined} active={active}/><span className="reel-byline"><span className="reel-author-name">{author}</span><span className="reel-note-type">Note · 24h</span></span></Link>
            <div className="reel-music-credit-slot">{note.track&&<Link className="reel-music-credit" to={'/track/'+encodeURIComponent(note.track.id)} title={credit}><Music2 size={13} aria-hidden="true"/><span>{credit}</span></Link>}</div>
          </div>
        </div>
        {caption&&<p className="reel-caption reel-note-caption">{caption}</p>}
        {(playbackError||preview.error)&&<p className="reel-note-error" role="alert">{playbackError||preview.error}</p>}
      </>} actions={<>
        {note.track&&<ReelPlayback playing={playing} loading={preview.loading} disabled={!active} muted={muted} onToggle={()=>playNote()} onMute={onMute}/>}
        <NoteReactions corner compact reel heartRequest={heartRequest} reactionRequest={reactionRequest} key={[user.id,note.id,note.expires_at].join(":")} profileId={profileId} note={note} canReact={!isOwn} active={active}/>
        {onDiscuss&&<ReelDiscussion id={'note-discussion-'+note.id} onClick={onDiscuss}/>}
        {onShare&&<ReelShare onClick={onShare}/>}
        <ReelMenu>
          <ReelSongOptions track={note.track} onUse={onUseSong}/>
          {!isOwn&&<button type="button" onClick={()=>setReactionRequest(request=>request+1)}>React with emoji</button>}
          {isOwn&&onEdit&&<button type="button" className="note-reel-edit" onClick={onEdit}>Edit or delete Note</button>}
          {!isOwn&&onReport&&<button type="button" onClick={onReport}><Flag size={16}/>Report note</button>}
          {!isOwn&&onBlock&&<button type="button" onClick={onBlock}>Block creator</button>}
        </ReelMenu>
        {note.track&&<Link className="reel-track-art" to={'/track/'+encodeURIComponent(note.track.id)} aria-label={'Open '+note.track.title}><Cover url={note.track.cover_art_url}/></Link>}
      </>}/>
    </div>;
  }
  return <div className={"public-notes " + (inline ? "public-notes-at-home" : composeOnly ? "public-notes-home-composer" : presentation === "popup" ? "public-notes-in-popup" : "public-notes-on-avatar") + (!valid ? " public-notes-empty" : "")} aria-label="PUBLIC Notes">
    {presentation === "popup" && valid && <p className="public-note-popup-label"><BrandMark/> Note</p>}
    {presentation === "popup" && loading && user?.id && <p className="public-note-popup-status" role="status">Loading note…</p>}
    {presentation === "popup" && error && !editing && <p className="public-note-error" role="alert">{error} <button type="button" className="underline" onClick={load}>Retry</button></p>}
    {showAvatar && (valid ? <button type="button" className={"public-note-avatar-bubble" + (note.track && note.appearance === "cover_flow" ? " is-flow" : "")} style={note.track && note.appearance === "cover_flow" ? {color:bubbleInk(flowColors),"--note-tail":flowColors[0],"--note-shadow":bubbleInk(flowColors)==="#ffffff"?"#000b":"#fffb"} : undefined} aria-label={"View PUBLIC Note: " + (note.emoji ? note.emoji+" " : "") + (note.track ? note.track.title + " by " + (note.track.artist || note.track.uploader_name || "PUBLIC artist") + (note.caption ? ". "+note.caption : "") : note.caption)} onClick={viewNote}>
      {note.track && note.appearance === "cover_flow" && <MotionGradient className="public-note-bubble-flow" colors={flowColors} active={active && !viewing && !editing} />}
      {note.emoji && <span className="public-note-emoji-badge" aria-hidden="true">{note.emoji}</span>}
      {note.track ? <SongNoteContent track={note.track} caption={note.caption} /> : <span className="public-note-text-only">{note.caption}</span>}
    </button> : isOwn && !fromHome && presentation !== "popup" ? <button type="button" className="public-note-create-dot" disabled={busy || loading} aria-label="Add a PUBLIC Note" onClick={open}>{loading ? <Loader2 size={14} className="animate-spin" /> : <Plus size={16} />}</button> : null)}
    {inline&&valid&&<>{noteBody}{isOwn&&onEdit&&<footer className="note-viewer-footer"><button type="button" className="public-note-post" onClick={onEdit}>Edit note</button></footer>}</>}
    {composeOnly&&!editing&&(loading||error)&&<Dialog open onOpenChange={open=>{if(!open)closeEditor();}}><DialogContent><DialogHeader><DialogTitle>Your note</DialogTitle><DialogDescription>{error||"Checking for your current note…"}</DialogDescription></DialogHeader>{error&&<button type="button" className="underline min-h-11" onClick={load}>Retry</button>}</DialogContent></Dialog>}
    {viewing && valid && <Dialog open onOpenChange={setViewing}><DialogContent className="public-note-dialog public-note-viewer"><DialogHeader><DialogTitle><BrandMark/> Note</DialogTitle><DialogDescription>{Date.parse(note.expires_at)-now<3600000 ? Math.max(1,Math.ceil((Date.parse(note.expires_at)-now)/60000))+"m left" : Math.ceil((Date.parse(note.expires_at)-now)/3600000)+"h left"}</DialogDescription></DialogHeader>
      {noteBody}
      <footer className="note-viewer-footer flex flex-wrap gap-2">
        <Link className="public-note-cancel inline-flex min-h-11 items-center" to={noteMomentPath(profileId,note)} onClick={()=>preview.stop()}>Open in Moments</Link>
        {isOwn&&<button type="button" className="public-note-post" onClick={open}>Edit note</button>}
      </footer>
    </DialogContent></Dialog>}
    {editing && <Dialog open={!picker} onOpenChange={value => { if (!value && !busy && !picker) closeEditor(); }}><DialogContent className="public-note-dialog public-note-composer public-note-studio" onOpenAutoFocus={event=>{event.preventDefault();event.target?.querySelector?.(":scope > button:last-child")?.focus();}} onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onInteractOutside={event=>{if(busy)event.preventDefault();}}>
      <DialogHeader className="note-studio-heading"><DialogTitle>Your note</DialogTitle><DialogDescription>Visible for 24 hours.</DialogDescription></DialogHeader>
      <div className="note-studio-scroll">
        <div className="note-studio-stage">
          <div className="note-studio-bubble" data-flow={draft&&appearance==="cover_flow"?"true":undefined} style={draft&&appearance==="cover_flow"?{color:bubbleInk(draftFlowColors),"--note-tail":draftFlowColors[0]}:undefined}>
            {draft&&appearance==="cover_flow"&&<MotionGradient className="note-studio-bubble-flow" colors={draftFlowColors} motion="flow" active={active&&editing&&!picker}/>}
            {emoji && <span className="note-studio-emoji" aria-hidden="true">{emoji}</span>}
            <label className="sr-only" htmlFor="public-note-caption">Your note</label>
            <textarea id="public-note-caption" maxLength={80} rows={2} placeholder="What’s on your mind?" value={caption} disabled={busy} aria-describedby="public-note-caption-count" onChange={e=>setCaption(e.target.value)} onKeyDown={e=>{if((e.metaKey||e.ctrlKey)&&e.key==="Enter"){e.preventDefault();save();}}}/>
            <span id="public-note-caption-count" className="note-studio-count">{caption.length}/80</span>
          </div>
          <div className="note-free-captions"><span>Quick Notes</span><div role="group" aria-label="Ready-to-post Notes">{FREE_SOCIAL_CAPTIONS.map(text=><button key={text} type="button" disabled={busy} aria-pressed={caption===text} onClick={()=>setCaption(text)}>{text}</button>)}</div><small>{caption.trim()&&!isFreeSocialCaption(caption.trim())?"Custom text is sent through content review. A song by itself or a quick Note skips paid review.":"Choose a quick Note or share an existing song to skip paid review."}</small></div>
          <Avatar user={user} size={88} active={active && !picker}/>
          <div className="note-studio-tools">
            <button type="button" disabled={busy} onClick={()=>{preview.stop();setPicker(true);}} aria-label={draft?"Change note song":"Add a song"}><Music2 size={17}/><span>{draft?"Change song":"Add music"}</span></button>
            <button type="button" ref={emojiTrigger} disabled={busy} aria-expanded={emojiOpen} aria-label="Choose note emoji" onClick={()=>setEmojiOpen(!emojiOpen)}><span aria-hidden="true">{emoji||"☺"}</span><span>Emoji</span></button>
          </div>
        </div>
        {emojiOpen && <div className="note-studio-emoji-panel"><div><strong>Make it yours</strong>{emoji&&<button type="button" disabled={busy} onClick={()=>{setEmoji("");setEmojiOpen(false);}}>Remove emoji</button>}</div><NoteEmojiPicker selected={emoji} disabled={busy} onSelect={value=>{setEmoji(value);setEmojiOpen(false);emojiTrigger.current?.focus();}}/></div>}
        {draft && <section className="note-studio-song" aria-label="Note song">
          <div className="note-studio-song-top"><span>Song</span><button type="button" className="public-note-clear-song" disabled={busy} onClick={()=>{preview.stop();setDraft(null);setDraftPlaybackError("");}}>Remove</button></div>
          <div className="note-studio-song-info"><span className="public-note-choice-art"><Cover url={draft.cover_art_url}/></span><div><strong><OverflowText text={draft.title}/></strong><small><OverflowText text={draft.artist||draft.uploader_name||"PUBLIC artist"}/></small></div><button type="button" className="public-note-preview-play" disabled={busy||preview.loading} aria-label={(preview.trackId===draft.id&&preview.playing?"Pause preview of ":"Preview ")+draft.title} onClick={()=>playDraft()}>{preview.loading?<Loader2 size={20} className="animate-spin"/>:preview.trackId===draft.id&&preview.playing?<Pause size={20} fill="currentColor"/>:<Play size={20} fill="currentColor"/>}</button></div>
          <div className="note-studio-playback-status"><span role="status">{preview.loading?"Loading preview…":preview.trackId===draft.id&&preview.playing?"Playing song":"Tap play to preview"}</span>{preview.trackId===draft.id&&<button type="button" disabled={busy||preview.loading} aria-label="Restart note preview" onClick={()=>playDraft(true)}><RotateCcw size={13}/>Restart</button>}</div>
          {(draftPlaybackError||preview.error)&&<p className="public-note-error" role="alert">{draftPlaybackError||preview.error}</p>}
          <details className="note-studio-style"><summary>Bubble style <span>{appearance==="cover_flow"?"Cover Flow":"Classic"}</span></summary><div className="public-note-appearance" role="group" aria-label="Song note appearance"><button type="button" disabled={busy} aria-pressed={appearance==="classic"} onClick={()=>setAppearance("classic")}>Classic</button><button type="button" disabled={busy} aria-pressed={appearance==="cover_flow"} onClick={()=>setAppearance("cover_flow")}>Cover Flow</button></div><div className={"public-note-avatar-bubble public-note-preview"+(appearance==="cover_flow"?" is-flow":"")} style={appearance==="cover_flow"?{color:bubbleInk(draftFlowColors),"--note-tail":draftFlowColors[0],"--note-shadow":bubbleInk(draftFlowColors)==="#ffffff"?"#000b":"#fffb"}:undefined}>{appearance==="cover_flow"&&<MotionGradient className="public-note-bubble-flow" colors={draftFlowColors} motion="flow" active={active&&editing&&!picker}/>}<SongNoteContent track={draft} caption={caption}/></div></details>
        </section>}
        {error&&<p role="alert" className="public-note-error">{error}</p>}
        {draft&&!!caption.trim()&&(!isFreeSocialCaption(caption.trim())||error.includes("service limit"))&&<button type="button" disabled={busy} className="note-studio-song-only" onClick={()=>save(false,true)}>Share song only</button>}
      </div>
      <div className="public-note-composer-actions">{valid?<button type="button" className="public-note-remove" disabled={busy} onClick={()=>save(true)}>Remove note</button>:<button type="button" className="public-note-cancel" disabled={busy} onClick={closeEditor}>Cancel</button>}<button type="button" className="public-note-post" disabled={busy||(!draft&&!caption.trim())} onClick={()=>save()}>{busy?<Loader2 size={18} className="animate-spin"/>:valid?"Update note":"Share note"}</button></div>
    </DialogContent></Dialog>}
    {editing && picker && <TrackPickerSheet title="Choose your note’s song" description="Choose a song to share in your note." className="note-studio-picker" tracks={userTracks.filter(track => track.is_published && track.approval_status === "approved")} selectedIds={draft ? [draft.id] : []} onToggle={(_id, track) => { preview.stop();setDraft(track); setDraftPlaybackError(""); setPicker(false); }} onClose={() => setPicker(false)} />}
  </div>;
}