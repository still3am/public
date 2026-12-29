import AutoRecover from "@/components/AutoRecover";
import { listRecords } from "@/lib/offlineCache";
import { deviceAccountActive } from "@/lib/devicePlaylists";
import { personalPickerRows } from "@/lib/personalMusicPicker";
import { useSafety } from "@/context/SafetyContext";
import { withReadTimeout } from "@/lib/readTimeout";
import IncrementalList from "@/components/IncrementalList";
import { readAllPages } from "@/lib/readPages";
import { Image } from "@/components/ui/image";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { base44, readTrackMetadata } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useLibrary } from "@/context/LibraryContext";
import { usePlayer } from "@/context/PlayerContext";
import { X, Plus, Check, Loader2, Search } from "lucide-react";

/** @param {any} props */
export default function QueueLibraryPicker({ open, onClose, catalog, onAddTrack, chosenIds, personalIds, personalLoading=false }) {
  const { user } = useAuth();
  const { ids } = useLibrary();
  const {blocked}=useSafety();
  const p = usePlayer();
  const playlist = typeof onAddTrack === "function";
  const [tracks, setTracks] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const searchInput = useRef(null);
  const [addedIds, setAddedIds] = useState(new Set());
  const [scope,setScope]=useState('all');
  const addedRef = useRef(new Set()),loadVersion = useRef(0);

  const load = useCallback(async () => {
    const request=++loadVersion.current;setLoadError(false);
    if(!user?.id){setTracks([]);setLoading(false);return;}
    const uid=user.id,active=()=>request===loadVersion.current&&deviceAccountActive(uid);
    setLoading(true);
    const downloadRead=Promise.resolve().then(()=>deviceAccountActive(uid)?listRecords(uid):[]).catch(()=>[]);
    const options={uid,blocked,allowExplicit:user?.show_explicit===true};
    void downloadRead.then(downloads=>{if(active()&&downloads.length)setTracks(previous=>personalPickerRows({...options,native:previous||[],downloads}));});
    try{
      if(typeof navigator!=='undefined'&&navigator.onLine===false)throw Error('Offline');
      const native=await withReadTimeout((async()=>{
        const items=await readAllPages(options=>base44.entities.LibraryItem.filter({user_id:uid},{sort:"-created_date",...options}));
        const trackIds=[...new Set((items||[]).map(item=>item.track_id).filter(Boolean))],list=[];
        for(let start=0;start<trackIds.length;start+=200)list.push(...await readAllPages(options=>readTrackMetadata({id:{$in:trackIds.slice(start,start+200)}},{...options})));
        const order=new Map(trackIds.map((id,i)=>[id,i]));
        return list.sort((a,b)=>(order.get(a.id)??0)-(order.get(b.id)??0));
      })(),12000);
      const downloads=await downloadRead;
      if(active())setTracks(personalPickerRows({...options,native,downloads}));
    }catch(error){
      if(active()){
        setLoadError(true);
        const status=Number(error?.response?.status??error?.status);
        if([401,403].includes(status)){
          const downloads=await downloadRead;
          if(active())setTracks(personalPickerRows({...options,downloads}));
        }
      }
    }finally{if(request===loadVersion.current)setLoading(false);}
  }, [user?.id,user?.show_explicit,blocked]);

  useEffect(() => {addedRef.current = new Set();setAddedIds(new Set());setQuery("");setScope('all');}, [open, user?.id]);
  useEffect(() => {
    if (!open) return;
    const queued = new Set(playlist ? chosenIds : [...(p.queue || []).map((track) => track?.id),p.currentTrack?.id].filter(Boolean));
    queued.forEach((id) => addedRef.current.add(id));
    setAddedIds((previous) => {
      const next = new Set(previous);
      queued.forEach((id) => next.add(id));
      return next;
    });
  }, [open, p.queue, p.currentTrack?.id, playlist, chosenIds]);
  useEffect(() => {setTracks(null);loadVersion.current++;}, [user?.id]);
  useEffect(() => {if (open && !playlist) load();return () => {loadVersion.current++;};}, [open, load, ids, playlist]);
  useEffect(()=>{if(!open||playlist)return;const refresh=()=>load(),account=e=>{if(e.type==='account:cleared'||e.key==='public:active-account'&&!deviceAccountActive(user?.id)){loadVersion.current++;setTracks(null);setLoading(false);}};window.addEventListener('online',refresh);window.addEventListener('offlinecache:change',refresh);window.addEventListener('storage',account);window.addEventListener('account:cleared',account);return()=>{window.removeEventListener('online',refresh);window.removeEventListener('offlinecache:change',refresh);window.removeEventListener('storage',account);window.removeEventListener('account:cleared',account);};},[open,playlist,load,user?.id]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = ((playlist ? catalog : deviceAccountActive(user?.id)?tracks:[]) || []).filter(track=>!blocked.has(track.uploader_id)&&(user?.show_explicit===true||!track.explicit)&&(!playlist||scope==='all'||scope==='personal'&&personalIds?.has(track.id)||scope==='downloaded'&&track._offline));
    if (!q) return rows;
    if (playlist) {
      const normalize = (value) => String(value || "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
      const words = normalize(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
      if (!words.length) return [];
      return rows.filter((track) => {
        const searchable = normalize([track.title, track.artist, track.album_name].filter(Boolean).join(" "));
        return words.every((word) => searchable.includes(word));
      });
    }
    return rows.filter(
      (t) =>
      t.title?.toLowerCase().includes(q) ||
      t.artist?.toLowerCase().includes(q) ||
      t.uploader_name?.toLowerCase().includes(q)
    );
  }, [tracks, query, catalog, playlist,blocked,user?.id,user?.show_explicit,scope,personalIds]);

  if (!open) return null;

  const addOne = (track) => {
    if (addedRef.current.has(track.id)) return;
    addedRef.current.add(track.id);
    if (playlist) onAddTrack(track);
    else p.addToQueue(track);
    setAddedIds((prev) => new Set(prev).add(track.id));
  };

  const addAll = () => {const remaining = filtered.filter((track) => !addedRef.current.has(track.id));if (!remaining.length) return;remaining.forEach((track) => addedRef.current.add(track.id));p.addManyToQueue(remaining);setAddedIds(new Set(addedRef.current));};

  return (
    <div role="dialog" aria-modal="true" aria-label={playlist ? "Add songs to playlist" : "Add music from your library"} onKeyDown={(e) => {if (e.key === "Escape") {e.stopPropagation();onClose();}}} data-public-dialog tabIndex={-1} className="queue-library-picker absolute inset-0 z-[60] text-white flex flex-col animate-[fadeIn_.2s_ease-out]">
      <div className="flex items-center justify-between px-5 pt-8 pb-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          
          <h2 className="text-lg font-bold truncate">{playlist ? "Add songs" : "Add to queue"}</h2>
        </div>
        <button
          onClick={onClose}
          className="queue-library-close -mr-2 active:scale-90 transition"
          aria-label="Close">
          
          <X size={22} />
        </button>
      </div>

      <div className="px-5 pb-3 shrink-0">
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
          
          <input
            ref={searchInput}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus onKeyDown={(e) => {if (e.key === "Escape") {e.stopPropagation();onClose();}}}
            aria-label={playlist ? "Search songs to add to playlist" : "Search songs to add to queue"} placeholder={playlist ? "Search songs or artists" : "Search your library"}
            className={"queue-library-search w-full pl-10 py-2.5 rounded-full border placeholder:text-white/55 focus:outline-none transition " + (playlist ? "pr-12 text-base" : "pr-3 text-sm")} />
          
          {playlist && query ? (
            <button
              type="button"
              className="absolute inset-y-0 right-0 grid min-w-11 place-items-center"
              aria-label="Clear song search"
              onClick={() => {
                setQuery("");
                searchInput.current?.focus();
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          ) : null}
        </div>
        {playlist&&personalIds&&<div role="group" aria-label="Music source" className="queue-library-source flex flex-wrap gap-2 mt-3">{[['all','All music'],['personal','Your music'],['downloaded','Downloaded']].map(([value,label])=><button key={value} type="button" aria-pressed={scope===value} className={'min-h-11 px-3 rounded-full text-xs font-semibold '+(scope===value?'bg-white text-black':'bg-white/10 text-white/85')} onClick={()=>setScope(value)}>{label}</button>)}</div>}
        {!playlist && filtered.length>0 &&
        <button
          type="button"
          onClick={addAll} disabled={filtered.every((track) => addedIds.has(track.id))}
          className="queue-library-add-all mt-2 text-xs font-semibold px-3 py-1.5 rounded-full active:scale-95 transition">
          
            Add remaining ({filtered.filter((track) => !addedIds.has(track.id)).length})
          </button>
        }
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-10">
        {loadError && <div role="alert" className="px-3 py-4 text-sm"><p>Couldn’t refresh your library. Downloaded and previously loaded songs may still be available.</p><AutoRecover scope="QueueLibraryPicker.jsx7152" run={load} disabled={loading||(typeof navigator!=='undefined'&&navigator.onLine===false)}/></div>}
        {(playlist ? catalog === null||scope!=='all'&&personalLoading&&!filtered.length : loading && tracks === null) ?
        <div className="flex justify-center py-16">
            <Loader2 className="animate-spin text-muted-foreground" />
          </div> :
        loadError && tracks === null ? null : !filtered.length ?
        <div className="text-center py-16 px-6">
            <p className="text-sm text-muted-foreground">
              {query ? "No matches." : playlist ? scope==='downloaded'?"No downloaded songs on this device.":scope==='personal'?"Your music will appear here.":"No songs available." : loadError?"No downloaded songs are available right now.":"Your library is empty."}
            </p>
          </div> :

        <IncrementalList items={filtered} resetKey={query} className="space-y-0.5" renderItem={(t) => {
          const added = addedIds.has(t.id),current=!playlist&&p.currentTrack?.id===t.id;
          return (
            <div
              key={t.id}
              className="queue-library-track-row flex items-center gap-3 px-2 py-2 rounded-lg transition">
              
                  <div className="w-10 h-10 rounded overflow-hidden bg-muted shrink-0">
                    {t.cover_art_url &&
                <Image src={t.cover_art_url} alt="" className="w-full h-full" fittingType="fill" />
                }
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{t.title}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {t.artist || t.uploader_name || "Unknown"}{t._offline?' · Downloaded':''}{current?' · Current song':''}
                    </div>
                  </div>
                  <button
                type="button"
                onClick={() => addOne(t)}
                disabled={added}
                className={`queue-library-add-song shrink-0 w-11 h-11 min-w-11 min-h-11 rounded-full grid place-items-center active:scale-90 transition ${
                added ?
                "bg-foreground text-background" :
                "bg-muted hover:bg-accent"}`
                }
                data-pm-queue-item={added ? "added" : "ready"} aria-pressed={added}
                aria-label={current ? `${t.title} is the current song` : added ? `${t.title} is already added` : `Add ${t.title} to ${playlist ? "playlist" : "queue"}`}>
                
                    {added ? <Check size={16} /> : <Plus size={16} />}
                  </button>
                </div>);

        }} />
        }
      </div>
    </div>);

}