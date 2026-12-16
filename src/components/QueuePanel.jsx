import usePlaySimilar from '@/hooks/usePlaySimilar';
import { useLongPressMenu } from '@/hooks/useLongPressMenu';
import { createPortal } from "react-dom";
import { useEffect, useMemo, useState } from "react";
import { useCoverUrl } from "@/hooks/useCoverUrl";
import {
  Radio, Loader2, X, Trash2, Play, Pause, Plus, Music2, GripVertical, GitMerge,
  SkipBack, SkipForward, Shuffle, Repeat, Repeat1, Infinity as InfinityIcon } from
"lucide-react";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { useNavigate } from "react-router-dom";
import { usePlayer } from "@/context/PlayerContext";
import { formatTime } from "@/lib/audio-utils";
import QueueLibraryPicker from "@/components/QueueLibraryPicker";
import TrackOptionsMenu from "@/components/track/TrackOptionsMenu";
import { useTransitions } from "@/hooks/useTransitions";
import { TRANSITION_MODES } from "@/lib/transitions";

function QueueCover({ url }) {
  const cover = useCoverUrl(url);
  return cover ? <img src={cover} alt="" className="w-full h-full object-cover" /> : <Music2 size={18} className="text-muted-foreground" />;
}

/** @param {any} props */
function QueueMenuRow({ provided, dragging, children }) {
  const lp = useLongPressMenu(dragging, { allowButtons: true });
  return <div ref={(node) => {provided.innerRef(node);lp.ref.current = node;}} {...provided.draggableProps} {...lp.handlers}
  onClickCapture={(event) => {if (lp.consumeLongPress()) {event.preventDefault();event.stopPropagation();}}}
  style={{ ...provided.draggableProps.style, touchAction: dragging ? 'none' : 'pan-y' }}
  className={'queue-upcoming-row song-menu-surface group flex items-center gap-3 px-2 py-2 rounded-xl transition ' + (dragging ? 'bg-accent ring-1 ring-border' : 'hover:bg-accent')}>{children(lp)}</div>;
}

export default function QueuePanel({ open, onClose, embedded = false }) {
  const p = usePlayer();
  const t = useTransitions();
  const similar=usePlaySimilar(p);
  const nav = useNavigate();
  const [showPicker, setShowPicker] = useState(false);
  const [dragRows, setDragRows] = useState(null);
  useEffect(() => {
    if (!open) {setShowPicker(false);setDragRows(null);}
  }, [open]);

  const { upcoming, history } = useMemo(() => {
    const upcoming = [], history = [];
    p.queue.forEach((trk, i) => {
      if (i > p.currentIndex) upcoming.push({ trk, i });
      else if (i < p.currentIndex) history.push({ trk, i });
    });
    return { upcoming, history };
  }, [p.queue, p.currentIndex]);
  const displayUpcoming = dragRows || upcoming;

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
        <button type="button" aria-label={p.autoPlayNext ? "Autoplay on. Turn off similar music after your queue ends" : "Autoplay off. Play similar music after your queue ends"} title="Autoplay similar music after your queue ends" aria-busy={p.autoplayLoading} disabled={p.autoplayLoading} aria-pressed={p.autoPlayNext} onClick={() => Promise.resolve(p.setAutoPlayNext(!p.autoPlayNext)).catch(()=>{})}>{p.autoplayLoading?<Loader2 size={20} className="animate-spin"/>:<InfinityIcon size={22} strokeWidth={2}/>}<span>Autoplay {p.autoPlayNext?"on":"off"}</span></button>
      </div>

      <div className="queue-discovery">
        <button type="button" onClick={similar.start} disabled={!p.currentTrack||similar.loading||p.device?.connected===false} aria-busy={similar.loading}>{similar.loading?<Loader2 size={19} className="animate-spin"/>:<Radio size={19}/>}<span>Play Similar</span></button>
        <p>Related music after your queued songs. Autoplay keeps going when the queue ends.</p>
        {similar.message&&<p role="status">{similar.message}</p>}
      </div>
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
          {!displayUpcoming.length ? <div className="queue-empty">
            
            <strong>Nothing up next</strong>
            <p>Add songs from your library or use a song’s menu to play it next.</p>
            <button type="button" className="chrome-button" onClick={() => setShowPicker(true)}><Plus size={16} />Add music</button>
          </div> : <DragDropContext
          onDragStart={() => setDragRows(upcoming)}
          onDragEnd={(res) => {
            const rows = dragRows || upcoming;setDragRows(null);
            if (!res.destination) return;
            const source = rows[res.source.index], target = rows[res.destination.index];
            if (!source || !target || source.i === target.i) return;
            // Keep the occurrence, not just the song ID. Playback can advance mid-drag.
            if (source.i <= p.currentIndex || target.i <= p.currentIndex) return;
            if (p.queue[source.i] !== source.trk || p.queue[target.i] !== target.trk) return;
            p.moveInQueue(source.i, target.i);
          }}>
            <Droppable droppableId="queue">
              {(dropProvided) => <div className="queue-list" ref={dropProvided.innerRef} {...dropProvided.droppableProps}>
                {displayUpcoming.map(({ trk: tt, i }, pos) => <Draggable key={tt.id + "-" + i} draggableId={tt.id + "-" + i} index={pos}>{(dragProvided, snapshot) =>
                <QueueMenuRow provided={dragProvided} dragging={snapshot.isDragging}>{(lp) => <>
                    {(tt._publicSimilar||tt._publicAutoplay)&&!(displayUpcoming[pos-1]?.trk._publicSimilar||displayUpcoming[pos-1]?.trk._publicAutoplay)&&<span className="queue-similar-boundary">Similar recommendations</span>}
                    <div {...dragProvided.dragHandleProps} className="queue-drag-handle" aria-label={"Reorder " + tt.title} title="Drag to reorder"><GripVertical size={17} /></div>
                    <div className="queue-track-art"><QueueCover url={tt.cover_art_url} /><button type="button" onClick={() => p.playQueueItem(i)} aria-label={"Play " + (tt.title || "song")}><Play size={14} fill="white" /></button></div>
                    <button type="button" onClick={() => p.playQueueItem(i)} className="queue-track-copy">
                      <strong>{tt.title}</strong>{(tt._publicSimilar||tt._publicAutoplay)&&<small className="queue-recommendation-label">{tt._publicSimilar?"Play Similar":"Autoplay"}</small>}<span>{tt.artist || tt.uploader_name || "Unknown"}</span>
                    </button>
                    <span className="queue-track-duration">{Number.isFinite(tt.duration_seconds) && tt.duration_seconds > 0 ? formatTime(tt.duration_seconds) : "—"}</span>
                    <TrackOptionsMenu className="song-menu-reveal" openSignal={lp.signal} anchorRef={lp.ref} track={tt} size={16}
                    buttonClassName="queue-track-menu"
                    items={[{ icon: Trash2, label: "Remove from queue", danger: true, onClick: () => p.removeFromQueue(i) }]} />
                  </>}</QueueMenuRow>
                }</Draggable>)}
                {dropProvided.placeholder}
              </div>}
            </Droppable>
          </DragDropContext>}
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