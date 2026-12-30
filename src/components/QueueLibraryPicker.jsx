import AutoRecover from "@/components/AutoRecover";
import { listRecords } from "@/lib/offlineCache";
import { deviceAccountActive } from "@/lib/devicePlaylists";
import { personalPickerRows } from "@/lib/personalMusicPicker";
import {readLibraryRows} from "@/lib/libraryRows";
import {makePickerSearchIndex,searchPickerIndex,confirmedPickerIds,pendingPickerIds} from "@/lib/queuePickerState";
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
import { X, Plus, Check, Search } from "lucide-react";

/** @param {any} props */
export default function QueueLibraryPicker(props){
  const {user}=useAuth();
  return <AccountQueuePicker key={user?.id||"signed-out"} {...props} user={user}/>;
}
function AccountQueuePicker({ user, open, onClose, catalog, onAddTrack, chosenIds, personalIds, personalLoading=false }) {
  const { ids } = useLibrary();
  const {blocked}=useSafety();
  const p = usePlayer();
  const playlist = typeof onAddTrack === "function";
  const [tracks, setTracks] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const searchInput = useRef(null);
  const [pendingIds,setPendingIds]=useState(new Set()),[actionMessage,setActionMessage]=useState("");
  const [scope,setScope]=useState('all');
  const pending=useRef(new Map()),timers=useRef(new Set()),loadVersion=useRef(0),nativeSnapshot=useRef([]);
  const addedIds=useMemo(()=>confirmedPickerIds(playlist,chosenIds,p.queue,p.currentTrack?.id),[playlist,chosenIds,p.queue,p.currentTrack?.id]);
  const disconnected=!playlist&&p.device?.connected===false;

  const load = useCallback(async () => {
    const request=++loadVersion.current;setLoadError(false);
    if(!user?.id){nativeSnapshot.current=[];setTracks([]);setLoading(false);return;}
    const uid=user.id,active=()=>request===loadVersion.current&&deviceAccountActive(uid);
    setLoading(true);
    const downloadRead=Promise.resolve().then(()=>deviceAccountActive(uid)?listRecords(uid):[]).catch(()=>[]);
    const options={uid,blocked,allowExplicit:user?.show_explicit===true};
    void downloadRead.then(downloads=>{if(active()&&(downloads.length||nativeSnapshot.current.length))setTracks(personalPickerRows({...options,native:nativeSnapshot.current,downloads}));});
    try{
      if(typeof navigator!=='undefined'&&navigator.onLine===false)throw Error('Offline');
      const native=await withReadTimeout((async()=>{
        const items=await readLibraryRows(base44.entities.LibraryItem,{user_id:uid},{sort:"-created_date",isCurrent:active});
        const trackIds=[...new Set((items||[]).map(item=>item.track_id).filter(Boolean))],list=[];
        for(let start=0;start<trackIds.length;start+=200){if(!active())throw Error("Library changed");list.push(...await readAllPages(options=>{if(!active())throw Error("Library changed");return readTrackMetadata({id:{$in:trackIds.slice(start,start+200)}},{...options});}));}
        const order=new Map(trackIds.map((id,i)=>[id,i]));
        return list.sort((a,b)=>(order.get(a.id)??0)-(order.get(b.id)??0));
      })(),12000);
      const downloads=await downloadRead;
      if(active()){nativeSnapshot.current=native;setTracks(personalPickerRows({...options,native,downloads}));}
    }catch(error){
      if(active()){
        setLoadError(true);
        const status=Number(error?.response?.status??error?.status);
        if([401,403].includes(status)){
          const downloads=await downloadRead;
          if(active()){nativeSnapshot.current=[];setTracks(personalPickerRows({...options,downloads}));}
        }
      }
    }finally{if(request===loadVersion.current)setLoading(false);}
  }, [user?.id,user?.show_explicit,blocked]);

  useEffect(()=>{pending.current.clear();setPendingIds(new Set());setActionMessage("");setQuery("");setScope("all");return()=>{for(const timer of timers.current)clearTimeout(timer);timers.current.clear();pending.current.clear();};},[open,user?.id]);
  useEffect(()=>{for(const id of addedIds)pending.current.delete(id);setPendingIds(pendingPickerIds(pending.current,addedIds));},[addedIds]);
  useEffect(() => {if (open && !playlist) load();return () => {loadVersion.current++;};}, [open, load, ids, playlist]);
  useEffect(()=>{if(!open||playlist)return;const refresh=()=>load(),account=e=>{if(e.type==='account:cleared'||e.key==='public:active-account'&&!deviceAccountActive(user?.id)){loadVersion.current++;nativeSnapshot.current=[];setTracks(null);setLoading(false);}};window.addEventListener('online',refresh);window.addEventListener('offlinecache:change',refresh);window.addEventListener('storage',account);window.addEventListener('account:cleared',account);return()=>{window.removeEventListener('online',refresh);window.removeEventListener('offlinecache:change',refresh);window.removeEventListener('storage',account);window.removeEventListener('account:cleared',account);};},[open,playlist,load,user?.id]);

  const rows=useMemo(()=>((playlist?catalog:deviceAccountActive(user?.id)?tracks:[])||[]).filter(track=>!blocked.has(track.uploader_id)&&(user?.show_explicit===true||!track.explicit)&&(!playlist||track.is_published!==false||track.uploader_id===user?.id)&&(!playlist||scope==='all'||scope==='personal'&&personalIds?.has(track.id)||scope==='downloaded'&&track._offline)),[tracks,catalog,playlist,blocked,user?.id,user?.show_explicit,scope,personalIds]);
  const index=useMemo(()=>makePickerSearchIndex(rows),[rows]),filtered=useMemo(()=>searchPickerIndex(index,query),[index,query]);
  const remaining=filtered.filter(track=>!addedIds.has(track.id)&&!pendingIds.has(track.id));
  if(!open)return null;

  function submit(tracks,action){
    if(disconnected)return;
    if(!user?.id||!deviceAccountActive(user.id)){setActionMessage("Your account is not ready. Reopen the picker after sign-in.");return;}
    const selected=tracks.filter(track=>track?.id&&!addedIds.has(track.id)&&!pending.current.has(track.id));
    if(!selected.length)return;
    const token=Symbol(),ids=[...new Set(selected.map(t=>t.id))];
    ids.forEach(id=>pending.current.set(id,token));setPendingIds(pendingPickerIds(pending.current,addedIds));setActionMessage("");
    const expire=(failed=false)=>{
      let changed=false;for(const id of ids)if(pending.current.get(id)===token){pending.current.delete(id);changed=true;}
      if(changed){setPendingIds(new Set(pending.current.keys()));setActionMessage(failed?"Could not add music. Try again.":"Addition not confirmed yet. Check your "+(playlist?"playlist":"queue")+" and try again.");}
    };
    const timer=setTimeout(()=>{timers.current.delete(timer);expire();},p.device?.kind==="tv"?8000:3000);timers.current.add(timer);
    try{Promise.resolve(action(selected)).then(value=>{if(value===false){clearTimeout(timer);timers.current.delete(timer);expire(true);}}).catch(()=>{clearTimeout(timer);timers.current.delete(timer);expire(true);});}
    catch{clearTimeout(timer);timers.current.delete(timer);expire(true);}
  }
  const addOne=track=>submit([track],selected=>playlist?onAddTrack(selected[0]):p.addToQueue(selected[0]));
  const addAll=()=>submit(remaining,selected=>p.addManyToQueue(selected));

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
            aria-label={playlist ? "Search songs to add to playlist" : "Search songs to add to queue"} placeholder={playlist ? "Search songs, artists or albums" : "Search your library"}
            className="queue-library-search w-full pl-10 pr-12 min-h-11 py-2.5 rounded-full border placeholder:text-white/55 focus:outline-none transition text-base" />
          
          {query ? (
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
          onClick={addAll} disabled={disconnected||!remaining.length}
          className="queue-library-add-all mt-2 text-xs font-semibold px-3 min-h-11 rounded-full active:scale-95 transition">
          
            Add remaining ({remaining.length})
          </button>
        }
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-10">
        {(actionMessage||disconnected)&&<p role="status" className="px-3 py-3 text-sm">{disconnected?"Reconnecting to Public TV. Add music once connected.":actionMessage}</p>}
        {loadError && <div role="alert" className="px-3 py-4 text-sm"><p>Couldn’t refresh your library. Downloaded and previously loaded songs may still be available.</p><AutoRecover scope="QueueLibraryPicker.jsx7152" run={load} disabled={loading||(typeof navigator!=='undefined'&&navigator.onLine===false)}/></div>}
        {(playlist ? catalog === null||scope!=='all'&&personalLoading&&!filtered.length : loading && tracks === null) ?
        <div role="status" className="text-center py-16 text-sm text-muted-foreground">Loading your songs…</div> :
        loadError && tracks === null ? null : !filtered.length ?
        <div className="text-center py-16 px-6">
            <p className="text-sm text-muted-foreground">
              {query ? "No matches." : playlist ? scope==='downloaded'?"No downloaded songs on this device.":scope==='personal'?"Your music will appear here.":"No songs available." : loadError?"No downloaded songs are available right now.":"Your library is empty."}
            </p>
          </div> :

        <IncrementalList items={filtered} resetKey={query+"|"+scope} className="space-y-0.5" renderItem={(t) => {
          const added = addedIds.has(t.id),adding=pendingIds.has(t.id),current=!playlist&&p.currentTrack?.id===t.id;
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
                disabled={added||adding||disconnected}
                className={`queue-library-add-song shrink-0 w-11 h-11 min-w-11 min-h-11 rounded-full grid place-items-center active:scale-90 transition ${
                added ?
                "bg-foreground text-background" :
                "bg-muted hover:bg-accent"}`
                }
                data-pm-queue-item={added ? "added" : adding?"adding":"ready"} aria-pressed={added} aria-busy={adding}
                aria-label={current ? `${t.title} is the current song` : added ? `${t.title} is already added` : adding?`Adding ${t.title}`:`Add ${t.title} to ${playlist ? "playlist" : "queue"}`}>
                
                    {added ? <Check size={16} /> : adding?<span aria-hidden="true">···</span>:<Plus size={16} />}
                  </button>
                </div>);

        }} />
        }
      </div>
    </div>);

}