import "./profile-edit-controls.css";
import "./profile-song.css";
import { Link } from "react-router-dom";
import ArtistLinks from "@/components/ArtistLinks";
import { useAuth } from "@/lib/AuthContext";
import {useSafety} from "@/context/SafetyContext";
import { useNotePreview } from "@/hooks/useNotePreview";
import { useEffect, useState } from "react";
import { readPublishedProfileTracks } from "@/api/base44Client";
import {withReadTimeout} from "@/lib/readTimeout";
import { useCoverUrl } from "@/hooks/useCoverUrl";
import { Image } from "@/components/ui/image";
import { Play, Pause, X, Music2 } from "lucide-react";
import TrackPickerSheet from "@/components/profile/TrackPickerSheet";
import HoverTrackMenu from "@/components/track/HoverTrackMenu";
import { useLongPressMenu } from "@/hooks/useLongPressMenu";

function RetainedSong({pending,disabled,onReplace,onRemove}){
  return <div className="profile-song-edit-card flex items-center gap-3 p-3 rounded-2xl border border-border bg-foreground/[0.02]">
    <div className="w-14 h-14 rounded-xl bg-foreground/10 grid place-items-center shrink-0"><Music2 size={22} aria-hidden="true"/></div>
    <div className="flex-1 min-w-0"><div className="text-sm font-semibold">{pending?"Loading profile song…":"Saved profile song"}</div><p className="text-xs text-muted-foreground">{pending?"Your selection is retained.":"Details unavailable. Your selection is unchanged."}</p></div>
    <button type="button" className="min-h-11 px-3 rounded-full text-xs font-semibold border border-border" disabled={disabled} onClick={onReplace}>Change</button>
    <button type="button" className="profile-edit-circle relative hover:bg-foreground/10" disabled={disabled} onClick={onRemove} aria-label="Remove profile song"><X size={16}/></button>
  </div>;
}
/** @param {any} props */
export default function ProfileSong({
  trackId,
  editMode,
  userTracks,
  onChange,
  active = true,
  disabled = false,
  fillHeight = false
}) {
  const { user } = useAuth(),{blocked}=useSafety();
  const preview = useNotePreview({ active: active && !editMode, accountId: user?.id, scope: trackId, resumeOnEnd: true });
  const [previewError, setPreviewError] = useState("");
  const [loaded,setLoaded]=useState({key:"",track:null,status:"pending"});
  const key=JSON.stringify([user?.id||"",trackId||"",[...blocked].sort()]);
  const pending=loaded.key!==key||loaded.status==="pending";
  const track=loaded.key===key&&!blocked.has(loaded.track?.uploader_id)?loaded.track:null;
  const [revision,setRevision]=useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const lp = useLongPressMenu(editMode, { allowButtons: true });

  useEffect(() => {
    let active=true;setLoaded({key,track:null,status:"pending"});
    if(!trackId||!user?.id){setLoaded({key,track:null,status:"ready"});return;}
    withReadTimeout(Promise.resolve().then(()=>readPublishedProfileTracks([trackId],user.id)),12000).then(rows=>{
      if(active)setLoaded({key,track:rows.find(row=>row.id===trackId)||null,status:"ready"});
    }).catch(()=>{if(active)setLoaded({key,track:null,status:"error"});});
    return ()=>{active=false;};
  },[key,revision]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(()=>{const fresh=()=>setRevision(n=>n+1);window.addEventListener("catalog:invalidate",fresh);window.addEventListener("account:cleared",fresh);return()=>{window.removeEventListener("catalog:invalidate",fresh);window.removeEventListener("account:cleared",fresh);};},[]);

  const coverUrl = useCoverUrl(track?.cover_art_url);
  const isPlaying = preview.trackId === trackId && preview.playing;

  async function handlePlay() {
    if (!track || lp.consumeLongPress() || preview.loading) return;
    setPreviewError('');try {await preview.play(track);} catch {setPreviewError('Couldn’t preview this song. Check your connection and try again.');}
  }
  useEffect(() => setPreviewError(''), [key]);

  // Nothing to show and nothing to pick: no card at all, so a profile whose
  // featured track was deleted doesn't leave an empty box next to it.
  if (!editMode && !track) return null;

  if (fillHeight) {
    // The card owns its width so an absent track takes no space in the row.
    return (
      <div className="profile-featured md:w-80 lg:w-96 shrink-0">
      <div ref={lp.ref} {...lp.handlers} className="song-menu-surface group h-full flex flex-col rounded-2xl ring-1 ring-inset ring-foreground/10 bg-card overflow-hidden">
        {editMode ?
          trackId && track ?
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-4 text-center">
              <div className="w-20 h-20 rounded-xl overflow-hidden bg-foreground/10 shrink-0">
                {coverUrl && <Image src={coverUrl} fittingType="fill" alt="" className="w-full h-full" />}
              </div>
              <div className="w-full min-w-0">
                <div className="text-sm font-semibold truncate">{track.title}</div>
                <div className="text-xs text-foreground/50 truncate">{track.artist || track.uploader_name}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                disabled={disabled} onClick={() => setPickerOpen(true)}
                className="min-h-11 px-3 py-1.5 rounded-full text-xs font-semibold border border-border hover:bg-foreground/5 transition">
                
                  Change
                </button>
                <button
                disabled={disabled} onClick={() => onChange("")}
                type="button" className="profile-edit-circle relative hover:bg-foreground/10 text-foreground/50"
                aria-label="Remove profile song">
                
                  <X size={16} />
                </button>
              </div>
            </div> : trackId ? <RetainedSong pending={pending} disabled={disabled} onReplace={()=>setPickerOpen(true)} onRemove={()=>onChange("")}/> :

          <div className="flex-1 flex items-center justify-center p-4">
              <button
              disabled={disabled} onClick={() => setPickerOpen(true)}
              className="w-full p-4 rounded-2xl border-2 border-dashed border-border text-sm text-foreground/50 hover:bg-foreground/[0.02] transition">
              
                + Choose your profile song
              </button>
            </div> :

          trackId && track ?
          <div className="profile-featured-content flex-1 flex flex-col items-center justify-center gap-2 md:gap-3 p-3 md:p-4 text-center">
            <div className="w-14 h-14 md:w-20 md:h-20 rounded-xl overflow-hidden bg-foreground/10 shrink-0">
              {coverUrl && <Image src={coverUrl} fittingType="fill" alt="" className="w-full h-full" />}
            </div>
            <div className="w-full min-w-0">
              <div className="text-xs md:text-sm font-semibold truncate">{track.title}</div>
              <div className="text-[11px] md:text-xs text-foreground/50 truncate">{track.artist || track.uploader_name}</div>
            </div>
            <button
              onClick={handlePlay}
              className="w-10 h-10 md:w-12 md:h-12 rounded-full bg-foreground text-background grid place-items-center shrink-0 active:scale-90 transition shadow-md"
              aria-label={`${isPlaying ? "Pause" : "Play"} ${track.title || "profile song"}`}>
              
              {isPlaying ? <Pause size={20} fill="currentColor" className="w-4 h-4 md:w-5 md:h-5" /> : <Play size={20} fill="currentColor" className="ml-0.5 w-4 h-4 md:w-5 md:h-5" />}
            </button>
            <HoverTrackMenu track={track} lp={lp} size={18} />
          </div> :
          null}
        {pickerOpen &&
          <TrackPickerSheet publicProfileOnly
            title="Choose profile song"
            selectedIds={trackId ? [trackId] : []}
            max={1}
            tracks={userTracks}
            onToggle={async (id, chosen) => {
              const saved = await onChange(id, chosen);
              if (saved === false) return;
              setPickerOpen(false);
            }}
            onClose={() => setPickerOpen(false)} />

          }
      </div>
      </div>);

  }

  if (editMode) {
    return (
      <div className="mb-6">
        

        
        {trackId && track ?
        <div className="profile-song-edit-card flex items-center gap-3 p-3 rounded-2xl border border-border bg-foreground/[0.02]">
            <div className="w-14 h-14 rounded-xl overflow-hidden bg-foreground/10 shrink-0">
              {coverUrl && <Image src={coverUrl} fittingType="fill" alt="" className="w-full h-full" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold truncate">{track.title}</div>
              <div className="text-xs text-foreground/50 truncate">{track.artist || track.uploader_name}</div>
            </div>
            <button
            disabled={disabled} onClick={() => setPickerOpen(true)}
            className="min-h-11 px-3 py-1.5 rounded-full text-xs font-semibold border border-border hover:bg-foreground/5 transition">
            
              Change
            </button>
            <button
            disabled={disabled} onClick={() => onChange("")}
            type="button" className="profile-edit-circle relative hover:bg-foreground/10 text-foreground/50"
            aria-label="Remove profile song">
            
              <X size={16} />
            </button>
          </div> : trackId ? <RetainedSong pending={pending} disabled={disabled} onReplace={()=>setPickerOpen(true)} onRemove={()=>onChange("")}/> :

        <button
          disabled={disabled} onClick={() => setPickerOpen(true)}
          className="w-full p-4 rounded-2xl border-2 border-dashed border-border text-sm text-foreground/50 hover:bg-foreground/[0.02] transition">
          
            + Choose your profile song
          </button>
        }
        {pickerOpen &&
        <TrackPickerSheet publicProfileOnly
          title="Choose profile song"
          selectedIds={trackId ? [trackId] : []}
          max={1}
          tracks={userTracks}
          onToggle={async (id, chosen) => {
            const saved = await onChange(id, chosen);
            if (saved === false) return;
            setPickerOpen(false);
          }}
          onClose={() => setPickerOpen(false)} />

        }
      </div>);

  }

  if (!trackId || !track) return null;

  return <div className="mb-6">
   <div ref={lp.ref} {...lp.handlers} className="profile-feature-song song-menu-surface group">
    <div className="profile-song-artwork">
     <Link to={'/track/' + track.id} className="profile-song-cover" aria-label={'Open ' + track.title}>
      {coverUrl ? <Image src={coverUrl} fittingType="fill" alt="" className="w-full h-full" /> : <Music2 size={26} aria-hidden="true" />}
     </Link>

    </div>
    <div className="profile-feature-meta">
     <Link to={'/track/' + track.id} className="profile-song-title" title={track.title}>{track.title}</Link>
     <ArtistLinks artist={track.artist || track.uploader_name} className="text-xs text-muted-foreground" />
    </div>
    <div className="profile-song-controls">
     <button type="button" disabled={preview.loading} onClick={handlePlay} className="profile-preview-button" title={isPlaying ? 'Pause preview' : 'Preview song'} aria-busy={preview.loading} aria-label={(isPlaying ? 'Pause preview of ' : 'Preview ') + track.title} aria-pressed={isPlaying}>
      {isPlaying ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
     </button>
     <HoverTrackMenu track={track} lp={lp} size={20} /></div>
   </div>
   {previewError && <p role="alert" className="profile-editor-error">{previewError}</p>}
  </div>;
}
