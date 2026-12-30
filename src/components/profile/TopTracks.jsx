import AutoRecover from "@/components/AutoRecover";
import "./profile-edit-controls.css";
import "./profile-rotation.css";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { GripVertical, Music2, Play, Pause, X, Plus, ArrowLeftRight } from "lucide-react";
import { reorderTopTracks } from "@/lib/profileEditing";
import { useEffect, useRef, useState } from "react";
import {withReadTimeout} from "@/lib/readTimeout";
import { readPublishedProfileTracks } from "@/api/base44Client";
import {useAuth} from "@/lib/AuthContext";
import {useSafety} from "@/context/SafetyContext";
import { usePlayer } from "@/context/PlayerContext";
import { useCoverUrl } from "@/hooks/useCoverUrl";
import HomeSpotlight from "@/components/HomeSpotlight";
import TrackPickerSheet from "./TrackPickerSheet";
import HoverTrackMenu from "@/components/track/HoverTrackMenu";
import { useLongPressMenu } from "@/hooks/useLongPressMenu";

function Cover({ url = "", className = "" }) {
  const source = useCoverUrl(url),[broken, setBroken] = useState("");
  return <div className={"rotation-cover " + className}>{source && broken !== source ? <img src={source} alt="" loading="lazy" onError={() => setBroken(source)} /> : <Music2 size={26} aria-hidden="true" />}</div>;
}
function PinnedTrackCard({ track, queue, index, position, onError, onSelect, selected = true }) {
  const p = usePlayer(),current = p.currentTrack?.id === track.id,playing = current && p.isPlaying;
  const lp = useLongPressMenu(false, { allowButtons: true }),busy=useRef(false);
  const [pending,setPending]=useState(false);
  async function play(e) {
    e.stopPropagation();if(lp.consumeLongPress()||busy.current||index<0)return;
    busy.current=true;setPending(true);onSelect?.();
    try{if(current)await p.togglePlay();else await p.playTrackAt(queue,index);}
    catch{onError?.("Couldn’t play this song.");}
    finally{busy.current=false;setPending(false);}
  }
  return <article ref={lp.ref} {...lp.handlers} className={"rotation-card song-menu-surface" + (playing ? " is-playing" : "")}>
 <div className="rotation-art"><Cover url={track.cover_art_url} /><span className="rotation-position">{String(position + 1).padStart(2, "0")}</span>
 <button type="button" className="rotation-play" tabIndex={selected?0:-1} aria-current={selected?"true":undefined} disabled={pending} aria-busy={pending} onClick={play} aria-label={(playing ? "Pause " : "Play ") + (track.title || "song")}><span>{playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}</span></button>
 <HoverTrackMenu track={track} lp={lp} size={18} className="rotation-menu" buttonClassName="rotation-menu-button" triggerTabIndex={selected?0:-1} />
 </div><div className="rotation-caption"><strong title={track.title}>{track.title || "Untitled song"}</strong><span title={track.artist || track.uploader_name}>{track.artist || track.uploader_name || "Unknown artist"}</span></div>
 </article>;
}
export default function TopTracks({ trackIds = [], editMode, userTracks, onChange, label, onLabelChange, onEdit, disabled = false }) {
  const player = usePlayer(),{user}=useAuth(),{blocked}=useSafety();
  const [loaded,setLoaded]=useState({key:"",tracks:[],status:"pending"}),[pickerOpen,setPickerOpen]=useState(false),[replaceId,setReplaceId]=useState(""),[error,setError]=useState(""),[revision,setRevision]=useState(0),[playBusy,setPlayBusy]=useState(null);
  const blockedKey=[...blocked].sort().join(",");
  const idsKey=JSON.stringify([user?.id||"",trackIds,blockedKey]);
  const playLock=useRef(null),latestKey=useRef(idsKey);latestKey.current=idsKey;
  useEffect(()=>{setError("");},[idsKey]);
  useEffect(() => {
    let active=true;setLoaded({key:idsKey,tracks:[],status:"pending"});
    if(!user?.id||!trackIds.length){setLoaded({key:idsKey,tracks:[],status:"ready"});return;}
    withReadTimeout(Promise.resolve().then(()=>readPublishedProfileTracks(trackIds,user.id)),12000).then(tracks=>{
      if(active&&latestKey.current===idsKey)setLoaded({key:idsKey,tracks,status:"ready"});
    }).catch(()=>{
      if(active&&latestKey.current===idsKey)setLoaded({key:idsKey,tracks:[],status:"error"});
    });
    return ()=>{active=false;};
  },[idsKey,revision]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(()=>{const refresh=()=>setRevision(n=>n+1);window.addEventListener("catalog:invalidate",refresh);window.addEventListener("account:cleared",refresh);return()=>{window.removeEventListener("catalog:invalidate",refresh);window.removeEventListener("account:cleared",refresh);};},[]);
  const loading=loaded.key!==idsKey||loaded.status==="pending",loadFailure=loaded.key===idsKey&&loaded.status==="error"?"Song details could not load. Your saved selections are unchanged.":"",byId=new Map(loaded.key===idsKey?loaded.tracks.filter(t=>!blocked.has(t.uploader_id)).map(t=>[t.id,t]):[]);
  const pinnedTracks=trackIds.map(id=>byId.get(id)).filter(Boolean),missing=loading||loadFailure?[]:trackIds.filter(id=>!byId.has(id));
  function toggle(id) {
    if (disabled) return;
    if (replaceId) {if (!trackIds.includes(replaceId)||trackIds.includes(id)) throw Error("Choose a different song.");onChange(trackIds.map((old) => old === replaceId ? id : old));setReplaceId("");setPickerOpen(false);return;}
    onChange(trackIds.includes(id) ? trackIds.filter((t) => t !== id) : trackIds.length < 8 ? [...trackIds, id] : trackIds);
  }
  function replace(id) {setReplaceId(id);setPickerOpen(true);}
  async function playAll(){
    if(!pinnedTracks.length||playLock.current?.key===idsKey)return;
    const request={key:idsKey};playLock.current=request;setPlayBusy(idsKey);setError("");
    try{player.setShuffle(false);await player.playTrackAt(pinnedTracks,0);}
    catch{if(latestKey.current===idsKey)setError("Couldn’t play these songs.");}
    finally{if(playLock.current===request){playLock.current=null;setPlayBusy(null);}}
  }
  const rotationItems = trackIds.map((id, position) => {
    const track = byId.get(id);
    return { id, position, title: track?.title || (loading ? "Loading song…" : loadFailure ? "Song details not loaded" : "Song unavailable"), artist: track?.artist || track?.uploader_name, track };
   });
  const renderCover = ({ id, track, position, title }, select, selected) => track
    ? <PinnedTrackCard key={id} track={track} queue={pinnedTracks} index={pinnedTracks.findIndex((item) => item.id === id)} position={position} onError={message=>{if(latestKey.current===idsKey)setError(message);}} onSelect={select} selected={selected} />
    : <article key={id} className="rotation-card rotation-unavailable">
     <div className="rotation-art"><Cover /><span className="rotation-position">{String(position + 1).padStart(2, "0")}</span></div>
     <div className="rotation-caption"><strong>{title}</strong></div>
     {!loading && onEdit && <button type="button" className="rotation-manage" tabIndex={selected?0:-1} onClick={onEdit}>Manage song</button>}
    </article>;
  if (!editMode && !trackIds.length) return null;
  return <section className={editMode ? "profile-pinned-section profile-rotation mb-8" : "profile-rotation profile-rotation-carousel-only mb-8"} aria-label={editMode ? "Edit your Top 8" : label || "My rotation"}>
 <div className="profile-top8-heading">
  <h2>{editMode ? "Your Top 8" : label || "My rotation"}</h2>
  {!editMode && pinnedTracks.length > 0 && <div className="rotation-heading-actions">
   <button type="button" disabled={playBusy===idsKey} aria-busy={playBusy===idsKey} onClick={playAll}><Play size={14} fill="currentColor" />Play all</button>
  </div>}
 </div>
 {editMode && <><label className="profile-top8-label">Section title<input aria-label="Top 8 section title" maxLength={40} disabled={disabled} placeholder="My rotation" value={label || ""} onChange={(e) => onLabelChange?.(e.target.value)} /></label><p className="text-xs text-muted-foreground mb-3">Choose up to eight songs. Drag a handle to reorder, or focus it and press Space to use the arrow keys. Save changes when you’re done.</p>
 <DragDropContext onDragEnd={({ source, destination }) => {if (destination && !disabled) onChange(reorderTopTracks(trackIds, source.index, destination.index));}}>
 <Droppable droppableId="profile-top-eight">{(provided) => <div className="profile-top8-edit-list" ref={provided.innerRef} {...provided.droppableProps}>{trackIds.map((id, index) => {const t = byId.get(id);return <Draggable key={id} draggableId={id} index={index} isDragDisabled={disabled}>{(drag) => <div ref={drag.innerRef} {...drag.draggableProps} className="profile-top8-edit-row"><div className="profile-top8-handle" aria-label={"Move " + (t?.title || "unavailable song")} {...drag.dragHandleProps}><GripVertical size={19} /></div><Cover url={t?.cover_art_url} className="rotation-edit-cover" /><div className="profile-top8-edit-meta"><strong>{index + 1}. {t?.title || (loading ? "Loading song…" : loadFailure ? "Song details not loaded" : "Unavailable song")}</strong><small>{t?.artist || (loading ? "Finding this song…" : loadFailure ? "Selection retained. Retry or replace." : "This spot can be replaced or removed")}</small></div><div className="rotation-edit-actions"><button type="button" disabled={disabled || loading} className="rotation-replace" aria-label={"Replace " + (t?.title || "unavailable song")} onClick={() => replace(id)}><ArrowLeftRight size={16} /><span>Replace</span></button><button type="button" disabled={disabled} className="profile-edit-circle profile-edit-circle-small" aria-label={"Remove " + (t?.title || "unavailable song")} onClick={() => onChange(trackIds.filter((tid) => tid !== id))}><X size={16} /></button></div></div>}</Draggable>;})}{provided.placeholder}</div>}</Droppable></DragDropContext>
 <button type="button" disabled={disabled || trackIds.length >= 8} onClick={() => {setReplaceId("");setPickerOpen(true);}} className="playlist-action"><Plus size={16} />Add songs · {trackIds.length}/8</button></>}
 {!editMode && <div className="rotation-carousel" aria-busy={loading}>
  <HomeSpotlight carouselLabel={(label || "My rotation") + " carousel"} tracks={rotationItems} renderCover={renderCover} />
 </div>}
 {loadFailure&&<div className="rotation-feedback" role="status"><span>{loadFailure}</span><AutoRecover scope="TopTracks.jsx8392" run={()=>setRevision(n=>n+1)} disabled={loading}/></div>}
 {missing.length > 0 && <div className="rotation-feedback" role="status"><span>{missing.length} {missing.length === 1 ? "song couldn’t" : "songs couldn’t"} load. {onEdit || editMode ? "You can retry, replace or remove them." : "Try again later."}</span><AutoRecover scope="TopTracks.jsx8392" run={() => setRevision((v) => v + 1)} disabled={loading}/></div>}
 {error && <p role="alert" className="profile-editor-error">{error}</p>}
 {pickerOpen && <TrackPickerSheet publicProfileOnly title={replaceId ? "Replace this song" : "Choose your Top 8"} description={replaceId ? "Choose a different song. Your replacement stays in the same spot until you save." : undefined} selectedIds={replaceId ? [] : trackIds} excludedIds={replaceId ? trackIds : []} max={replaceId ? 1 : 8} tracks={userTracks} onToggle={toggle} onClose={() => {setPickerOpen(false);setReplaceId("");}} />}
 </section>;
}