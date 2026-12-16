import React from 'react';import {useLongPressMenu} from './src/hooks/useLongPressMenu';import {createRoot} from 'react-dom/client';import './src/index.css';import './src/mobile-music.css';import './src/desktop.css';
const useNavigate=()=>()=>{},useCoverUrl=()=>null,useTransitions=()=>({mode:'off'}),TRANSITION_MODES={OFF:'off'},usePlaySimilar=()=>({}),QueueLibraryPicker=()=>null,TrackOptionsMenu=()=>null,formatTime=()=>'',usePlayer=()=>window.p;
function App(){const [queue,setQueue]=React.useState(['Current','First','Second','Third','Fourth','Fifth','Sixth','Seventh','Eighth','Ninth','Tenth','Last'].map(title=>({title,id:title})));window.p={currentIndex:0,queue,currentTrack:queue[0],repeat:'off',moveInQueue:(a,b)=>{let q=[...queue];q.splice(b,0,...q.splice(a,1));setQueue(q)},playQueueItem:()=>window.unwanted=true};return <div style={{height:'100dvh',transform:'translateZ(0)',background:'#222'}}><QueuePanel open embedded={!location.search}/></div>};createRoot(document.getElementById('root')).render(<App/>);

import { createPortal } from "react-dom";
import { useEffect, useMemo, useState } from "react";

import {
  Blend, Loader2, X, Trash2, Play, Pause, Plus, Music2, GripVertical, GitMerge,
  SkipBack, SkipForward, Shuffle, Repeat, Repeat1, Infinity as InfinityIcon } from
"lucide-react";
import {useRef} from "react";








function QueueCover({ url }) {
  const cover = useCoverUrl(url);
  return cover ? <img src={cover} alt="" className="w-full h-full object-cover" /> : <Music2 size={18} className="text-muted-foreground" />;
}

function QueueMenuRow({children}) {
  const lp=useLongPressMenu(false,{allowButtons:true});
  return <div ref={lp.ref} {...lp.handlers}
    onClickCapture={event=>{if(lp.consumeLongPress()){event.preventDefault();event.stopPropagation();}}}
    className="queue-upcoming-row song-menu-surface group flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-accent">
    {children(lp)}
  </div>;
}

// Keep the gesture on the grip. Moving elsewhere still scrolls the song list.
function ReorderList({rows,onDragEnd,children}) {
  const list=useRef(null), active=useRef(null), latest=useRef(onDragEnd);
  latest.current=onDragEnd;
  const [announcement,announce]=useState('');
  function finish(cancel=false){
    const d=active.current;
    if(!d)return;
    active.current=null;
    cancelAnimationFrame(d.frame);
    if(d.handle.hasPointerCapture(d.pointer))d.handle.releasePointerCapture(d.pointer);
    for(const node of d.nodes){node.style.removeProperty('transform');node.removeAttribute('data-moving');}
    d.container.removeAttribute('data-sorting');
    if(!cancel&&d.from!==d.to)move(d.from,d.to,d.rows,false);
  }
  useEffect(()=>{
    const cancel=()=>finish(true);
    window.addEventListener('blur',cancel);
    document.addEventListener('visibilitychange',cancel);
    return ()=>{cancel();window.removeEventListener('blur',cancel);document.removeEventListener('visibilitychange',cancel);};
  },[]);
  function move(from,to,snapshot,keyboard){
    if(to<0||to>=snapshot.length||from===to)return;
    const ok=latest.current({source:{index:from},destination:{index:to},rows:snapshot});
    announce(ok ? (snapshot[from].trk.title||'Song')+' moved to position '+(to+1)+' of '+snapshot.length : 'Queue changed. Try moving the song again.');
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
        if(active.current||!e.isPrimary||e.button!==0||rows.length<2)return;
        const handle=e.currentTarget,container=list.current,body=container.closest('.queue-body');
        const nodes=Array.from(container.children);
        const centers=nodes.map(node=>{const box=node.getBoundingClientRect();return box.top+box.height/2;});
        const {top,bottom}=body.getBoundingClientRect();
        handle.setPointerCapture(e.pointerId);
        active.current={nodes,handle,container,body,rows,centers,top,bottom,pointer:e.pointerId,
          start:e.clientY,y:e.clientY,scroll:body.scrollTop,from:pos,to:pos,frame:0,
          pitch:nodes[pos].offsetHeight+parseFloat(getComputedStyle(nodes[pos]).marginBottom||0)};
      },
      onPointerMove(e){
        const d=active.current;
        if(!d||e.pointerId!==d.pointer)return;
        d.y=e.clientY;
        if(!d.container.dataset.sorting&&Math.abs(d.y-d.start)<3)return;
        d.container.dataset.sorting='true';d.nodes[d.from].dataset.moving='true';
        if(!d.frame)d.frame=requestAnimationFrame(()=>tick(d));
      },
      onPointerUp(e){
        const d=active.current;
        if(d&&e.pointerId===d.pointer){d.y=e.clientY;paint(d);finish();}
      },
      onPointerCancel:e=>{if(active.current?.pointer===e.pointerId)finish(true);},
      onLostPointerCapture:e=>{if(active.current?.pointer===e.pointerId)finish(true);},
      onKeyDown(e){
        if(e.key==='Escape'&&active.current){e.stopPropagation();finish(true);return;}
        if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
        e.preventDefault();e.stopPropagation();
        move(pos,e.key==='Home'?0:e.key==='End'?rows.length-1:pos+(e.key==='ArrowUp'?-1:1),rows,true);
      },
      onContextMenu:e=>e.preventDefault()
    };
  }
  const visible=active.current?.rows||rows;
  return <><div ref={list} className="queue-list">{visible.map((row,pos)=>children(row,pos,visible,grip(pos),to=>move(pos,to,visible,false)))}</div>
    <span className="sr-only" role="status">{announcement}</span></>;
}

export default function QueuePanel({ open, onClose, embedded = false }) {
  const p = usePlayer();
  const t = useTransitions();
  const similar=usePlaySimilar(p);
  const nav = useNavigate();
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    if (!open) {setShowPicker(false);}
  }, [open]);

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
        <button type="button" aria-label={p.shuffle ? "Turn shuffle off" : "Turn shuffle on"} title="Shuffle" aria-pressed={p.shuffle} onClick={() => p.setShuffle(!p.shuffle)}><Shuffle size={18} /></button>
        <button type="button" aria-label={p.repeat === "off" ? "Turn repeat on" : p.repeat === "all" ? "Repeat one song" : "Turn repeat off"} title={p.repeat === "off" ? "Repeat off" : p.repeat === "all" ? "Repeat all" : "Repeat one"} aria-pressed={p.repeat !== "off"} onClick={() => p.setRepeat(p.repeat === "off" ? "all" : p.repeat === "all" ? "one" : "off")}>{p.repeat === "one" ? <Repeat1 size={18} /> : <Repeat size={18} />}</button>
        <button type="button" aria-label={p.autoPlayNext ? "Autoplay on. Turn off similar music after your queue ends" : "Autoplay off. Play similar music after your queue ends"} title="Autoplay similar music after your queue ends" aria-busy={p.autoplayLoading} disabled={p.autoplayLoading} aria-pressed={p.autoPlayNext} onClick={() => Promise.resolve(p.setAutoPlayNext(!p.autoPlayNext)).catch(()=>{})}>{p.autoplayLoading?<Loader2 size={20} className="animate-spin"/>:<InfinityIcon size={22} strokeWidth={2}/>}</button>
        <button type="button" onClick={similar.start} aria-label="Mix" title="Mix: build a listening mix after your queue" disabled={!p.currentTrack||similar.loading||p.device?.connected===false} aria-busy={similar.loading}>{similar.loading?<Loader2 size={20} className="animate-spin"/>:<Blend size={20}/>}</button>
      </div>
      {similar.message&&<p className="queue-discovery-status" role="status">{similar.message}</p>}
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
            {!embedded && <button type="button" onClick={p.togglePlay} className="queue-current-play" aria-label={p.isPlaying ? "Pause" : "Play"}>
              {p.isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
            </button>}
          </div>
        </section>}

        {transitionLabel && <button type="button" onClick={() => {onClose();nav("/settings/transitions");}}
      className="queue-transition"><GitMerge size={14} /><span>{transitionLabel} active</span><span>Edit</span></button>}

        <section className="queue-next-section">
          


        

          {upcoming.length > 0 && <div className="pm-queue-tools"><h3 className="pm-queue-summary">Up next · {upcoming.length} {upcoming.length === 1 ? "song" : "songs"}</h3>
            <button type="button" className="pm-queue-add" onClick={() => setShowPicker(true)}><Plus size={16} aria-hidden="true"/>Add music</button>
          </div>}
          {!upcoming.length ? <div className="queue-empty">
            
            <strong>Nothing up next</strong>
            <p>Add songs from your library or use a song’s menu to play it next.</p>
            <button type="button" className="chrome-button" onClick={() => setShowPicker(true)}><Plus size={16} />Add music</button>
          </div> : <ReorderList rows={upcoming} onDragEnd={res=>{
            const rows=res.rows||upcoming;
            if(!res.destination)return false;
            const source=rows[res.source.index],target=rows[res.destination.index];
            if(!source||!target||source.i===target.i||source.i<=p.currentIndex||target.i<=p.currentIndex)return false;
            if(p.queue[source.i]?.id!==source.trk.id||p.queue[target.i]?.id!==target.trk.id)return false;
            if(p.device?.kind!=='tv'&&(p.queue[source.i]!==source.trk||p.queue[target.i]!==target.trk))return false;
            if(p.device?.connected===false)return false;
            p.moveInQueue(source.i,target.i);
            return true;
          }}>
            {({trk:tt,i},pos,displayUpcoming,grip,moveTo)=>(
                <QueueMenuRow key={tt.id+'-'+i}>{lp=><>
                    {(tt._publicSimilar||tt._publicAutoplay)&&!(displayUpcoming[pos-1]?.trk._publicSimilar||displayUpcoming[pos-1]?.trk._publicAutoplay)&&<span className="queue-similar-boundary">Similar recommendations</span>}
                    <button type="button" {...grip} className="queue-drag-handle" aria-label={"Reorder " + tt.title} aria-keyshortcuts="ArrowUp ArrowDown Home End" disabled={displayUpcoming.length<2||p.device?.connected===false} title="Drag or use arrow keys to reorder"><GripVertical size={19} /></button>
                    <div className="queue-track-art"><QueueCover url={tt.cover_art_url} /><button type="button" onClick={() => p.playQueueItem(i)} aria-label={"Play " + (tt.title || "song")}><Play size={14} fill="white" /></button></div>
                    <button type="button" onClick={() => p.playQueueItem(i)} className="queue-track-copy">
                      <strong>{tt.title}</strong>{(tt._publicSimilar||tt._publicAutoplay)&&<small className="queue-recommendation-label">{tt._publicSimilar?"Mix":"Autoplay"}</small>}<span>{tt.artist || tt.uploader_name || "Unknown"}</span>
                    </button>
                    <span className="queue-track-duration">{Number.isFinite(tt.duration_seconds) && tt.duration_seconds > 0 ? formatTime(tt.duration_seconds) : "—"}</span>
                    <TrackOptionsMenu className="song-menu-reveal" openSignal={lp.signal} anchorRef={lp.ref} track={tt} size={16}
                    buttonClassName="queue-track-menu"
                    items={[
                      ...(pos>0&&p.device?.connected!==false?[{icon:ArrowUp,label:"Move up",onClick:()=>moveTo(pos-1)}]:[]),
                      ...(pos<displayUpcoming.length-1&&p.device?.connected!==false?[{icon:ArrowDown,label:"Move down",onClick:()=>moveTo(pos+1)}]:[]),
                      { icon: Trash2, label: "Remove from queue", danger: true, onClick: () => p.removeFromQueue(i) }]} />
                  </>}</QueueMenuRow>
            )}
          </ReorderList>}
        </section>

        {history.length > 0 && <details className="queue-history">
          <summary>Previously played <span>{history.length}</span></summary>
          <div>{history.map(({ trk: tt, i }) => <button type="button" key={tt.id + "-" + i} onClick={() => p.playQueueItem(i)} className="queue-history-row">
            <div className="queue-history-art"><QueueCover url={tt.cover_art_url} /></div><span><strong>{tt.title}</strong><small>{tt.artist || tt.uploader_name || "Unknown"}</small></span><Play size={14} />
          </button>)}</div>
        </details>}
      </div>

      {!embedded && p.currentTrack && <footer className="queue-transport">
        <div className="queue-transport-song"><span>{p.currentTrack.title}</span><small>{p.currentTrack.artist || p.currentTrack.uploader_name || "Unknown"}</small></div>
        <div className="queue-transport-controls">
          <button type="button" onClick={p.prev} aria-label="Previous song"><SkipBack size={19} fill="currentColor" /></button>
          <button type="button" onClick={p.togglePlay} aria-label={p.isPlaying ? "Pause" : "Play"} className="queue-transport-main">{p.isPlaying ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}</button>
          <button type="button" onClick={p.next} aria-label="Next song"><SkipForward size={19} fill="currentColor" /></button>
        </div>
      </footer>}

      <QueueLibraryPicker open={showPicker} onClose={() => setShowPicker(false)} />
    </div>;


  return embedded ? panel : createPortal(panel, document.body);
}