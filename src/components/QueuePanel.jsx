import usePlaySimilar from '@/hooks/usePlaySimilar';
import { useLongPressMenu } from '@/hooks/useLongPressMenu';
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCoverUrl } from "@/hooks/useCoverUrl";
import {
  Blend, X, ArrowUp, ArrowDown, Trash2, Play, Pause, Plus, Music2, GripVertical, GitMerge,
  Shuffle, Repeat, Repeat1, Infinity as InfinityIcon } from
"lucide-react";
import { useNavigate } from "react-router-dom";
import { usePlayer } from "@/context/PlayerContext";
import { formatTime } from "@/lib/audio-utils";
import QueueLibraryPicker from "@/components/QueueLibraryPicker";
import TrackOptionsMenu from "@/components/track/TrackOptionsMenu";
import { useTransitions } from "@/hooks/useTransitions";
import { TRANSITION_MODES } from "@/lib/transitions";
import {queueTransportAvailable,runQueueControl} from "@/lib/queueTransport";

function QueueCover({ url }) {
  const cover = useCoverUrl(url);
  return cover ? <img src={cover} alt="" className="w-full h-full object-cover" /> : <Music2 size={18} className="text-muted-foreground" />;
}

function QueueMenuRow({children}) {
  const lp=useLongPressMenu(false,{allowButtons:true});
  return <div ref={lp.ref} {...lp.handlers}
    onClickCapture={event=>{if(!event.currentTarget.contains(event.target instanceof Node?event.target:null))return;if(lp.consumeLongPress()){event.preventDefault();event.stopPropagation();}}}
    className="queue-upcoming-row song-menu-surface group flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-accent">
    {children(lp)}
  </div>;
}

// Compare queue occurrences, not just titles. Remote metadata may refresh without moving rows.
export function sameQueueSnapshot(previous, current, remote = false) {
  return previous.length === current.length && previous.every((row, i) =>
    row.i === current[i]?.i && row.trk.id === current[i]?.trk.id &&
    (remote || row.trk === current[i]?.trk));
}
// Keep the gesture on the grip. Moving elsewhere still scrolls the song list.
function ReorderList({rows,onDragEnd,children,remote=false,connected=true}) {
  const list=useRef(null), active=useRef(null), latest=useRef(onDragEnd);
  latest.current=onDragEnd;
  const [announcement,announce]=useState('');
  const [gestureRows,setGestureRows]=useState(null);
  function finish(cancel=false,unmount=false){
    const d=active.current;
    if(!d)return;
    active.current=null;
    cancelAnimationFrame(d.frame);
    try { if(d.handle.hasPointerCapture(d.pointer))d.handle.releasePointerCapture(d.pointer); } catch { /* Handle may have been removed. */ }
    for(const node of d.nodes){node.style.removeProperty('transform');node.removeAttribute('data-moving');}
    d.container.removeAttribute('data-sorting');
    if(!unmount)setGestureRows(null);
    if(!cancel&&d.moved&&d.from!==d.to)move(d.from,d.to,d.rows,false);
  }
  useEffect(()=>{
    const cancel=()=>finish(true);
    window.addEventListener('blur',cancel);
    window.addEventListener('resize',cancel);
    window.visualViewport?.addEventListener('resize',cancel);
    document.addEventListener('visibilitychange',cancel);
    return ()=>{finish(true,true);window.removeEventListener('blur',cancel);window.removeEventListener('resize',cancel);window.visualViewport?.removeEventListener('resize',cancel);document.removeEventListener('visibilitychange',cancel);};
  },[]);
  useEffect(()=>{
    if(active.current&&(!connected||!sameQueueSnapshot(active.current.rows,rows,remote))){finish(true);announce('Queue changed. Your previous order is preserved.');}
  },[rows,remote,connected]);
  function move(from,to,snapshot,keyboard){
    if(to<0||to>=snapshot.length||from===to)return;
    const ok=latest.current({source:{index:from},destination:{index:to},rows:snapshot});
    announce(ok ? (snapshot[from].trk.title||'Song')+' moved to position '+(to+1)+' of '+snapshot.length : 'Queue changed. Your previous order is preserved.');
    if(ok&&keyboard)requestAnimationFrame(()=>list.current?.children[to]?.querySelector('.queue-drag-handle')?.focus());
  }
  function paint(d){
    const delta=d.y-d.start+d.body.scrollTop-d.scroll;
    const center=d.centers[d.from]+delta;
    let to=d.from;
    while(to+1<d.nodes.length&&center>=d.centers[to+1]-1)to++;
    while(to>0&&center<=d.centers[to-1]+1)to--;
    if(to!==d.to){
      for(let i=Math.min(d.from,to,d.to);i<=Math.max(d.from,to,d.to);i++){
        if(i===d.from)continue;
        const shift=i>d.from&&i<=to?-d.pitch:i<d.from&&i>=to?d.pitch:0;
        d.nodes[i].style.transform='translateY('+shift+'px)';
      }
      d.to=to;
    }
    d.nodes[d.from].style.transform='translateY('+Math.max(d.centers[0]-d.centers[d.from],Math.min(delta,d.centers.at(-1)-d.centers[d.from]))+'px)';
  }
  function tick(d){
    if(active.current!==d)return;
    const edge=d.y<d.top+44?d.y-d.top-44:Math.max(0,d.y-d.bottom+44);
    const before=d.body.scrollTop;
    if(edge)d.body.scrollTop+=Math.max(-12,Math.min(12,edge*.26));
    paint(d);
    d.frame=edge&&before!==d.body.scrollTop?requestAnimationFrame(()=>tick(d)):0;
  }
  function grip(pos){
    return {
      onPointerDown(e){
        e.stopPropagation();
        if(active.current||!connected||!e.isPrimary||e.button!==0||rows.length<2)return;
        const handle=e.currentTarget,container=list.current,body=container?.closest('.queue-body');
        if(!container||!body)return;
        const nodes=Array.from(container.children);
        if(nodes.length!==rows.length||!nodes[pos])return;
        const centers=nodes.map(node=>{const box=node.getBoundingClientRect();return box.top+box.height/2;});
        const {top,bottom}=body.getBoundingClientRect();
        try {handle.setPointerCapture(e.pointerId);} catch {return;}
        active.current={nodes,handle,container,body,rows,centers,top,bottom,pointer:e.pointerId,
          start:e.clientY,y:e.clientY,scroll:body.scrollTop,from:pos,to:pos,frame:0,
          pitch:nodes[pos].offsetHeight+parseFloat(getComputedStyle(nodes[pos]).marginBottom||0),moved:false};
        setGestureRows(rows);
      },
      onPointerMove(e){
        const d=active.current;
        if(!d||e.pointerId!==d.pointer)return;
        d.y=e.clientY;
        if(!d.container.dataset.sorting&&Math.abs(d.y-d.start)<3)return;
        d.moved=true;d.container.dataset.sorting='true';d.nodes[d.from].dataset.moving='true';
        if(!d.frame)d.frame=requestAnimationFrame(()=>tick(d));
      },
      onPointerUp(e){
        const d=active.current;
        if(d&&e.pointerId===d.pointer){d.y=e.clientY;d.moved=d.moved||Math.abs(d.y-d.start)>=3;if(d.moved)paint(d);finish();}
      },
      onPointerCancel:e=>{if(active.current?.pointer===e.pointerId)finish(true);},
      onLostPointerCapture:e=>{if(active.current?.pointer===e.pointerId)finish(true);},
      onKeyDown(e){
        if(e.key==='Escape'&&active.current){e.stopPropagation();finish(true);return;}
        if(active.current||!connected||e.altKey||e.ctrlKey||e.metaKey||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
        e.preventDefault();e.stopPropagation();
        move(pos,e.key==='Home'?0:e.key==='End'?rows.length-1:pos+(e.key==='ArrowUp'?-1:1),rows,true);
      },
      onContextMenu:e=>e.preventDefault()
    };
  }
  const visible=gestureRows||rows;
  return <><div ref={list} className="queue-list">{visible.map((row,pos)=>children(row,pos,visible,grip(pos),to=>move(pos,to,visible,false)))}</div>
    <span className="sr-only" role="status">{announcement}</span></>;
}

export default function QueuePanel({ open, onClose, onNavigate, embedded = false }) {
  const p = usePlayer();
  const latestPlayer=useRef(p);latestPlayer.current=p;
  const connected=queueTransportAvailable(p);
  const guarded=action=>runQueueControl(()=>latestPlayer.current,action);
  const currentRow=(row)=>{const current=latestPlayer.current;return queueTransportAvailable(current)&&current.queue[row.i]?.id===row.trk.id&&(current.device?.kind==='tv'||current.queue[row.i]===row.trk);};
  const playRow=(row)=>{if(currentRow(row))latestPlayer.current.playQueueItem(row.i);};
  const removeUpcoming=(row)=>{if(currentRow(row)&&row.i>latestPlayer.current.currentIndex)latestPlayer.current.removeFromQueue(row.i);};
  const t = useTransitions();
  const similar=usePlaySimilar(p);
  const nav = useNavigate();
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    if (!open) {setShowPicker(false);}
  }, [open]);

  // While the queue owns the screen, the player dock stays out of the way.
  useEffect(() => {
    if (!open || embedded) return;
    document.documentElement.setAttribute("data-queue-open", "");
    return () => document.documentElement.removeAttribute("data-queue-open");
  }, [open, embedded]);

  const { upcoming, history } = useMemo(() => {
    const upcoming = [], history = [];
    p.queue.forEach((trk, i) => {
      if (i > p.currentIndex) upcoming.push({ trk, i });
      else if (i < p.currentIndex) history.push({ trk, i });
    });
    return { upcoming, history };
  }, [p.queue, p.currentIndex]);


  if (!open) return null;

  const transitionLabel = t.mode === TRANSITION_MODES.OFF ?
  null :
  t.isGapless ? "Gapless" :
  t.isCrossfade ? "Crossfade " + t.crossfadeSeconds + "s" :
  null;

  const panel =
  <div role={embedded ? "region" : "dialog"} aria-modal={embedded ? undefined : "true"} aria-label="Playback queue" data-public-dialog={embedded ? undefined : true} tabIndex={embedded ? undefined : -1}
  onKeyDown={(e) => {if (e.key === "Escape") {e.stopPropagation();if (showPicker) setShowPicker(false);else onClose?.();}}}
  className={`queue-panel ${embedded ? "queue-panel-embedded" : "fixed inset-0 z-[60] animate-[fadeIn_.22s_ease-out]"} bg-card text-foreground flex flex-col`}>
      {!embedded && (
        <header className="queue-header flex shrink-0 items-center justify-between">
          <h2 className="text-lg font-semibold">Queue</h2>
          <button type="button" className="queue-close-button h-11 w-11" aria-label="Close queue" onClick={() => onClose?.()}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>
      )}

      <div className="queue-playback-modes" role="group" aria-label="Playback modes">
        <button type="button" aria-label={p.shuffle ? "Turn shuffle off" : "Turn shuffle on"} title="Shuffle" aria-pressed={p.shuffle} disabled={!connected} onClick={() => guarded(current=>current.setShuffle(!current.shuffle))}><Shuffle size={18} /></button>
        <button type="button" aria-label={p.repeat === "off" ? "Turn repeat on" : p.repeat === "all" ? "Repeat one song" : "Turn repeat off"} title={p.repeat === "off" ? "Repeat off" : p.repeat === "all" ? "Repeat all" : "Repeat one"} aria-pressed={p.repeat !== "off"} disabled={!connected} onClick={() => guarded(current=>current.setRepeat(current.repeat === "off" ? "all" : current.repeat === "all" ? "one" : "off"))}>{p.repeat === "one" ? <Repeat1 size={18} /> : <Repeat size={18} />}</button>
        <button type="button" aria-label={p.autoPlayNext ? "Autoplay on. Turn off similar music after your queue ends" : "Autoplay off. Play similar music after your queue ends"} title="Autoplay similar music after your queue ends" aria-busy={p.autoplayLoading} disabled={!connected||p.autoplayLoading} aria-pressed={p.autoPlayNext} onClick={() => guarded(current=>Promise.resolve(current.setAutoPlayNext(!current.autoPlayNext)).catch(()=>{}))}><InfinityIcon size={22} strokeWidth={2}/></button>
        <button type="button" onClick={()=>guarded(()=>similar.start())} aria-label="Mix" title="Mix: build a listening mix after your queue" disabled={!p.currentTrack||similar.loading||p.device?.connected===false} aria-busy={similar.loading}><Blend size={20}/></button>
      </div>
      {!connected&&<p className="queue-discovery-status" role="status">Reconnecting to PUBLIC TV. Queue controls will resume when connected.</p>}
      {connected&&similar.message&&<p className={similar.loading||(similar.added>0&&!similar.partial)?"sr-only":"queue-discovery-status"} role="status">{similar.message}</p>}
      <div className="queue-body flex-1 min-h-0 overflow-y-auto">
        {!embedded && p.currentTrack && <section className="queue-current-section">
          <div className="queue-section-heading"><span>Now playing</span><span className="queue-live-dot" aria-hidden="true" /></div>
          <div className="queue-now-playing">
            <div className="queue-current-art"><QueueCover url={p.currentTrack.cover_art_url} /></div>
            <div className="queue-current-copy">
              <strong title={p.currentTrack.title}>{p.currentTrack.title}</strong>
              <span title={p.currentTrack.artist || p.currentTrack.uploader_name || "Unknown"}>{p.currentTrack.artist || p.currentTrack.uploader_name || "Unknown"}</span>
              {!embedded && <>
                <div className="queue-current-progress" role="progressbar" aria-label="Playback progress"
                  aria-valuenow={p.duration > 0 ? Math.min(100, Math.max(0, Math.round((p.position || 0) / p.duration * 100))) : undefined}
                  aria-valuetext={p.duration > 0 ? formatTime(p.position || 0) + " of " + formatTime(p.duration) : undefined}>
                  <div style={{ width: (p.duration ? Math.min(100, Math.max(0, p.position / p.duration * 100)) : 0) + "%" }} />
                </div>
                <div className="queue-current-times"><span>{formatTime(p.position)}</span><span>-{formatTime(Math.max(0, (p.duration || 0) - (p.position || 0)))}</span></div>
              </>}
            </div>
            {!embedded && <button type="button" onClick={()=>guarded(current=>current.togglePlay())} disabled={!connected} className="queue-current-play" aria-label={p.isPlaying ? "Pause" : "Play"}>
              {p.isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
            </button>}
          </div>
        </section>}

        {transitionLabel && <button type="button" onClick={() => {onClose?.();onNavigate?.();nav("/settings/transitions");}}
      className="queue-transition"><GitMerge size={14} /><span>{transitionLabel} active</span><span>Edit</span></button>}

        <section className="queue-next-section">
          


        

          {upcoming.length > 0 && <div className="pm-queue-tools"><h3 className="pm-queue-summary">Up next · {upcoming.length} {upcoming.length === 1 ? "song" : "songs"}</h3>
            <button type="button" className="pm-queue-add" data-halo="off" disabled={!connected} onClick={() => guarded(()=>setShowPicker(true))}><Plus size={16} aria-hidden="true"/>Add music</button>
          </div>}
          {!upcoming.length ? <div className="queue-empty">
            
            <strong>Nothing up next</strong>
            <p>Add songs from your library or use a song’s menu to play it next.</p>
            <button type="button" className="pm-queue-add" data-halo="off" disabled={!connected} onClick={() => guarded(()=>setShowPicker(true))}><Plus size={16} aria-hidden="true" />Add music</button>
          </div> : <ReorderList rows={upcoming} remote={p.device?.kind==='tv'} connected={connected} onDragEnd={res=>{
            const rows=res.rows||upcoming;
            if(!res.destination||!sameQueueSnapshot(rows,upcoming,p.device?.kind==='tv'))return false;
            const source=rows[res.source.index],target=rows[res.destination.index];
            if(!source||!target||source.i===target.i||source.i<=p.currentIndex||target.i<=p.currentIndex)return false;
            if(!currentRow(source)||!currentRow(target))return false;
            const current=latestPlayer.current;
            if(source.i<=current.currentIndex||target.i<=current.currentIndex)return false;
            const actualUpcoming=current.queue.slice(current.currentIndex+1).map((trk,j)=>({trk,i:current.currentIndex+1+j}));
            if(!sameQueueSnapshot(rows,actualUpcoming,current.device?.kind==='tv'))return false;
            current.moveInQueue(source.i,target.i);
            return true;
          }}>
            {({trk:tt,i},pos,displayUpcoming,grip,moveTo)=>(
                <QueueMenuRow key={tt.id+'-'+i}>{lp=><>
                    <button type="button" {...grip} className="queue-drag-handle" aria-label={"Reorder " + tt.title} aria-keyshortcuts="ArrowUp ArrowDown Home End" disabled={displayUpcoming.length<2||p.device?.connected===false} title="Drag or use arrow keys to reorder"><GripVertical size={19} /></button>
                    <div className="queue-track-art"><QueueCover url={tt.cover_art_url} /><button type="button" onClick={() => playRow({trk:tt,i})} disabled={!connected} aria-label={"Play " + (tt.title || "song")}><Play size={14} fill="white" /></button></div>
                    <button type="button" onClick={() => playRow({trk:tt,i})} disabled={!connected} className="queue-track-copy">
                      <strong>{tt.title}</strong>{(tt._publicSimilar||tt._publicAutoplay)&&<small className="queue-recommendation-label">{tt._publicSimilar?"Mix":"Autoplay"}</small>}<span>{tt.artist || tt.uploader_name || "Unknown"}</span>
                    </button>
                    <span className="queue-track-duration">{Number.isFinite(tt.duration_seconds) && tt.duration_seconds > 0 ? formatTime(tt.duration_seconds) : "—"}</span>
                    <TrackOptionsMenu className="song-menu-reveal" openSignal={lp.signal} anchorRef={lp.ref} track={tt} size={16}
                    buttonClassName="queue-track-menu"
                    items={[
                      ...(pos>0&&p.device?.connected!==false?[{icon:ArrowUp,label:"Move up",onClick:()=>moveTo(pos-1)}]:[]),
                      ...(pos<displayUpcoming.length-1&&p.device?.connected!==false?[{icon:ArrowDown,label:"Move down",onClick:()=>moveTo(pos+1)}]:[]),
                      { icon: Trash2, label: "Remove from queue", danger: true, disabled: !connected, onClick: () => removeUpcoming({trk:tt,i}) }]} />
                  </>}</QueueMenuRow>
            )}
          </ReorderList>}
        </section>

        {history.length > 0 && <details className="queue-history">
          <summary>Previously played <span>{history.length}</span></summary>
          <div>{history.map(({ trk: tt, i }) => <button type="button" key={tt.id + "-" + i} onClick={() => playRow({trk:tt,i})} disabled={!connected} className="queue-history-row">
            <div className="queue-history-art"><QueueCover url={tt.cover_art_url} /></div><span><strong>{tt.title}</strong><small>{tt.artist || tt.uploader_name || "Unknown"}</small></span><Play size={14} />
          </button>)}</div>
        </details>}
      </div>

      <QueueLibraryPicker open={showPicker} onClose={() => setShowPicker(false)} />
    </div>;


  return embedded ? panel : createPortal(panel, document.body);
}