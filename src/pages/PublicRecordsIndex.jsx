import { useAuth } from "@/lib/AuthContext";
import { useLibrary } from "@/context/LibraryContext";
import { base44, readTrackMetadata } from "@/api/base44Client";
import { useSafety } from "@/context/SafetyContext";
import {withReadTimeout} from "@/lib/readTimeout";
import {buildArtistDirectory, groupArtistDirectory, pickDirectoryLetter, directoryTrackQuery} from "@/lib/artistDirectory";
import { readAllPages } from "@/lib/readPages";
import LoadError from '@/components/LoadError';
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getPublishedTracks, getArtists } from "@/lib/catalogCache";
import PullToRefresh from "@/components/PullToRefresh";
import { Mic2, ChevronRight } from "lucide-react";
import {ContentRows} from "@/components/ContentSkeleton";
import { useCoverUrl } from "@/hooks/useCoverUrl";

function RecordArtwork({ source, name }) {
  const url = useCoverUrl(source);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  return <span className="record-artwork">{url && !failed ?
    <img src={url} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} /> :
    <span aria-hidden="true">{(name || "?").trim().slice(0, 1).toUpperCase()}</span>}</span>;
}

export default function PublicRecordsIndex() {
  const { user } = useAuth(),{ ids, revision } = useLibrary(),{blocked}=useSafety();
  const uid=user?.id??null;
  const [view, setView] = useState("library");
  const savedKey=useMemo(()=>view==="library"?JSON.stringify([...ids].sort()):"",[view,ids]);
  const scope=JSON.stringify([uid,view,!!user?.disabled,!!user?.is_blocked,[...blocked].sort(),savedKey]);
  const [loadError, setLoadError] = useState(false);
  const [directory, setArtists] = useState(null);
  const artists = directory?.scope === scope ? directory.rows : null;
  const [activeKey, setActiveKey] = useState("");
  const [query, setQuery] = useState("");
  const requestVersion = useRef(0);
  const groupRefs = useRef({});
  const currentScope=useRef(scope);currentScope.current=scope;

  const load = async (fresh = false) => {
    const request = ++requestVersion.current;setLoadError(false);
    const active=()=>request===requestVersion.current&&currentScope.current===scope;
    const done=(rows,partial=false)=>{if(active()){setArtists({scope,rows});setLoadError(partial);}};
    if(!uid||user?.disabled||user?.is_blocked){done([]);return;}
    try {
      if(view==="library"){
        const saved=[...ids];
        if(!saved.length){done([]);return;}
        // Resolve only saved IDs, using native account-scoped metadata and a
        // public-or-own predicate even for administrators. No full catalog read.
        const tracks=[];
        for(let offset=0;offset<saved.length;offset+=200){
          if(!active())return;
          const batch=saved.slice(offset,offset+200);
          const extra=await readAllPages(opts=>{if(!active())throw Error("Directory changed");return readTrackMetadata(directoryTrackQuery(uid,batch),{...opts,fields:["id","artist","cover_art_url","play_count","uploader_id","is_published","approval_status"]});});
          tracks.push(...extra);
        }
        if(!active())return;
        const records=await withReadTimeout(getArtists(fresh),10000).catch(()=>[]);
        done(buildArtistDirectory({view,uid,tracks,records,blocked}));
      }else{
        const followed=await readAllPages(opts=>base44.entities.ArtistSubscription.filter({created_by_id:uid},{...opts,fields:["id","artist_name","artist_key","created_by_id"]}));
        if(!active())return;
        if(!followed.length){done([]);return;}
        // Follow identities are useful before the optional catalog counts/cover
        // data finish. A failed enrichment must not turn them into zero songs.
        done(buildArtistDirectory({view,uid,followed,tracks:null,blocked}));
        const [records,catalog]=await Promise.allSettled([withReadTimeout(getArtists(fresh),10000),withReadTimeout(getPublishedTracks(fresh),25000)]);
        if(!active())return;
        done(buildArtistDirectory({view,uid,followed,tracks:catalog.status==="fulfilled"?catalog.value:null,records:records.status==="fulfilled"?records.value:[],blocked}));
      }
    } catch {if(active())setLoadError(true);}
  };

  useEffect(() => {
    load();return () => {requestVersion.current++;};
  }, [scope, ids, revision]);
  useEffect(()=>{const refresh=()=>load();const followChanged=()=>{if(view==="followed")refresh();};window.addEventListener("artist-follows:changed",followChanged);window.addEventListener("catalog:invalidate",refresh);window.addEventListener("online",refresh);return()=>{window.removeEventListener("artist-follows:changed",followChanged);for(const event of ["catalog:invalidate","online"])window.removeEventListener(event,refresh);};},[scope,ids,revision]);
  const groups = useMemo(()=>groupArtistDirectory(artists||[],query),[artists,query]);
  const letters=useMemo(()=>groups.map(g=>g.key),[groups]);
  const allLetters=useMemo(()=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").concat(letters.includes("#")?["#"]:[]),[letters]);
  const railRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [dragLetter, setDragLetter] = useState("");
  const [dragY, setDragY] = useState(0);
  const pointer=useRef(null);
  const dragKey=useRef("");
  useEffect(()=>{if(!letters.includes(activeKey))setActiveKey(letters[0]||"");},[letters,activeKey]);
  useEffect(()=>{pointer.current=null;dragKey.current="";setDragging(false);setDragLetter("");},[scope,query]);
  // Track which letter section is nearest the top of the viewport.
  useEffect(() => {
    if (!groups.length || !window.IntersectionObserver) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.
        filter((e) => e.isIntersecting).
        sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveKey(visible[0].target.getAttribute("data-key"));
      },
      { rootMargin: "-20% 0px -70% 0px", threshold: 0 }
    );
    groups.forEach((g) => {
      const el = groupRefs.current[g.key];
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, [groups]);

  const scrollToLetter = (key) => {
    const el = groupRefs.current[key];
    if (!el) return;
    el.scrollIntoView({ behavior: pointer.current!==null || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    setActiveKey(key);
  };

  const onPick = (clientY) => {
    const rail=railRef.current;
    if(!rail)return;
    const rect=rail.getBoundingClientRect();
    const key=pickDirectoryLetter(letters,clientY,rect.top,rect.height);
    if(!key)return;
    setDragY(clientY);
    if(key===dragKey.current)return;
    dragKey.current=key;setDragLetter(key);scrollToLetter(key);
    try{navigator.vibrate?.(8);}catch{}
  };
  const startDrag = (e) => {
    if(pointer.current!==null||e.button!==0)return;
    pointer.current=e.pointerId;dragKey.current="";setDragging(true);
    try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}
    e.preventDefault();onPick(e.clientY);
  };
  const moveDrag=e=>{if(pointer.current===e.pointerId)onPick(e.clientY);};
  const endDrag=e=>{if(pointer.current!==e.pointerId)return;pointer.current=null;dragKey.current="";setDragging(false);setDragLetter("");};


  return (
    <div className="directory-page max-w-3xl mx-auto pb-10">
      <header className="page-intro record-directory-intro"><h1>Behind the music.</h1><p>{view === "followed" ? "Artists you follow on Public." : "Artists from your saved music."}</p>{artists && <span className="record-directory-count">{artists.length} {artists.length === 1 ? "artist" : "artists"} {view === "library" ? "in your library" : "followed"}</span>}</header>
      

      

      <div className="view-switch mb-5" role="group" aria-label="Your artists"><button aria-pressed={view === "library"} onClick={() => setView("library")}>Library</button><button aria-pressed={view === "followed"} onClick={() => setView("followed")}>Followed</button></div>
      <div className="directory-toolbar">
      <div className="collection-tools"><input aria-label="Search the artist directory" placeholder="Find an artist" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => {if (e.key === "Escape") setQuery("");}} />{query && <button className="playlist-action" onClick={() => setQuery("")}>Clear search</button>}</div>
      {!!groups.length && <nav className="directory-desktop-alphabet hidden md:flex" aria-label="Jump to artist letter">{allLetters.map((letter) => <button type="button" key={letter} disabled={!letters.includes(letter)} aria-label={`Artists starting with ${letter}`} aria-current={activeKey === letter && letters.includes(letter) ? "location" : undefined} onClick={() => scrollToLetter(letter)}>{letter}</button>)}</nav>}
      </div>
      <PullToRefresh onRefresh={() => load(true)}>
        {loadError && <LoadError message="Your artist directory couldn’t refresh." onRetry={() => load(true)} />}
        {loadError && artists === null ? null : artists === null ?
        <ContentRows label="Loading artists" count={7}/> :
        artists.length === 0 ?
        <div className="text-center py-20">
            <div className="w-16 h-16 rounded-full bg-foreground/[0.05] grid place-items-center mx-auto mb-4">
              <Mic2 size={28} className="text-foreground/40" />
            </div>
            <h2 className="text-lg font-extrabold tracking-tight mb-1">{user ? "No artists here yet" : "Your artists, in one place"}</h2>
            <p className="text-sm text-foreground/50 max-w-xs mx-auto">
              {!user ? "Sign in to see artists from your library and the artists you follow." : view === "library" ? "Save songs to your library to see their artists here." : "Follow an artist from their page to keep them here."} <Link to={user ? "/search" : "/login?returnTo=%2Frecords"} className="block underline mt-3 min-h-11 inline-flex items-center">{user ? "Find music" : "Sign in"}</Link>
            </p>
          </div> :

        <div className="directory-results pr-11 md:pr-8">
            {!groups.length && <div className="collection-empty" role="status"><h2>No matching artists</h2><p>Try another name.</p></div>}
            {groups.map((g) =>
          <div key={g.key}>
                <div className="scroll-mt-[calc(env(safe-area-inset-top)+2.5rem)]" data-key={g.key} ref={(el) => groupRefs.current[g.key] = el}>
                  <div className="sticky top-[env(safe-area-inset-top)] md:top-0 z-10 px-2 py-2 bg-background border-b border-border/40">
                    <span className="text-[11px] font-extrabold tracking-[0.18em] text-foreground/40">
                      {g.key}
                    </span>
                  </div>
                  <div className="mt-0.5">
                    {g.items.map((a) => {
                  const href = a.record ?
                  `/records/${a.record.id}` :
                  `/artist?name=${encodeURIComponent(a.display)}`;
                  return (
                    <Link
                      key={a.key}
                      to={href}
                      className="record-directory-card group">
                      
                          <RecordArtwork source={a.cover || a.record?.cover_art_url || a.record?.avatar_url} name={a.display} />
                          <div className="record-directory-identity">
                            <span className="record-directory-name">{a.display}</span>
                            <span className="record-directory-meta">{a.count===null?"Following":a.count+" "+(a.count===1?"song":"songs")}</span>
                            



                        
                          </div>
                          <ChevronRight className="record-directory-arrow" size={18} aria-hidden="true" />
                        </Link>);

                })}
                  </div>
                </div>
              </div>
          )}
          </div>
        }
      </PullToRefresh>

      {/* iOS-style index — mobile only, tap & drag */}
      {artists && groups.length > 0 &&
      <>
          <div
          aria-label="Artist alphabet index, use arrow keys to jump" role="navigation" tabIndex={0} onKeyDown={(e) => {if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;e.preventDefault();const index = letters.indexOf(activeKey);const next = e.key === "Home" ? 0 : e.key === "End" ? letters.length - 1 : Math.max(0, Math.min(letters.length - 1, index + (e.key === "ArrowDown" ? 1 : -1)));scrollToLetter(letters[next]);}}
          ref={railRef}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          style={{height:`min(60dvh, ${Math.max(44,letters.length*18)}px)`}}
          className="md:hidden fixed right-0 top-1/2 -translate-y-1/2 z-30 touch-none select-none w-11 rounded-full bg-background/90 backdrop-blur-md flex flex-col items-center max-h-[60dvh] overflow-hidden">

          {letters.map((L) => {
            const isActive = activeKey === L;
            return (
              <span
                key={L}
                className={`font-semibold leading-none w-full flex-1 min-h-0 h-4 grid place-items-center transition-colors duration-150 text-[10px] ${isActive||dragLetter===L?"text-foreground":"text-foreground/60"}`}>
                
                  {L}
                </span>);

          })}
          </div>

          {/* Floating drag indicator bubble */}
          {dragging && dragLetter &&
        <div
          className="fixed right-12 md:right-14 z-40 pointer-events-none"
          style={{ top: Math.max(36, Math.min(window.innerHeight - 36, dragY)) }}>
          
              <div className="-translate-y-1/2 w-11 h-11 rounded-full bg-foreground text-background grid place-items-center text-base font-extrabold shadow-lg">
                {dragLetter}
              </div>
            </div>
        }
        </>
      }
    </div>);

}