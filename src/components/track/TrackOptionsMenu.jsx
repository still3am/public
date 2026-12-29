import './player-menu-glass.css';
import {wrappedTabTarget} from '@/lib/menuFocus';
import {reportActionError} from "@/lib/actionError";
import ArtistReleaseFollow from "@/components/ArtistReleaseFollow";
import {artistKey,artistReleaseNames} from "@/lib/artistReleaseModel";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal, Plus, Music2, X } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useCoverUrl } from "@/hooks/useCoverUrl";
import { useTrackMenuState } from "@/hooks/useTrackMenuState";
import { useTrackActions } from "@/components/track/useTrackActions";
import TrackMenuList from "@/components/track/TrackMenuList";
import PlayerSoundDialog from "@/components/PlayerSoundDialog";
import {usePlayer} from "@/context/PlayerContext";
import {SlidersHorizontal} from "lucide-react";
import ReportTrackDialog from "@/components/track/ReportTrackDialog";
import SendTrackModal from "@/components/track/SendTrackModal";
import PlaylistPickerModal from "@/components/playlist/PlaylistPickerModal";

const MENU_WIDTH = 240;

/** @param {any} props */
function SheetHeader({ track, onClose }) {
  const cover = useCoverUrl(track.cover_art_url);
  return (
    <div className="flex items-center gap-3 px-4 pb-3 border-b border-border">
      <div className="w-11 h-11 rounded-lg overflow-hidden bg-foreground/10 shrink-0 grid place-items-center">
        {cover ? <img src={cover} alt="" className="w-full h-full object-cover" /> : <Music2 size={16} />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold truncate">{track.title}</div>
        <div className="text-xs text-muted-foreground truncate">{track.artist || track.uploader_name || "Unknown"}</div>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
        aria-label="Close song options"
      >
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * The one track options menu used on every surface. The action set, order and
 * state-awareness live in useTrackActions; surfaces can only add `items`
 * (owner/admin tools, player extras) below the standard list.
 * Phones get a bottom sheet, larger screens a popover.
 */
/** @param {any} props */
export default function TrackOptionsMenu({
  track,
  items = [],
  onReport,
  variant = "icon",
  buttonClassName,
  appearance = "default",
  align = "right",
  size = 16,
  className = "",
  openSignal = 0,
  anchorRef,
  triggerTabIndex=0,
}) {
  const isMobile = useIsMobile();
  const player=usePlayer();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, bottom: undefined, left: 0, maxH: 400 });
  const [modal, setModal] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null),dialogRef=useRef(null),latestModal=useRef(modal);latestModal.current=modal;

  const menuState = useTrackMenuState(track, open);
  const { standard, manage } = useTrackActions(
    track || {},
    menuState,
    {
      openPicker: () => setModal("picker"),
      openReport: () => setModal("report"),
      openSend: () => setModal("send"),
      onReport,
    }
  );

  const place = (rect) => {
    const left = align === "right" ? rect.right - MENU_WIDTH : rect.left;
    const below = window.innerHeight - rect.bottom - 12;
    const flip = below < 320 && rect.top > below;
    setPos({
      left: Math.max(8, Math.min(left, window.innerWidth - MENU_WIDTH - 8)),
      top: flip ? undefined : rect.bottom + 6,
      bottom: flip ? Math.max(8,window.innerHeight-rect.top+6) : undefined,
      maxH: Math.max(80,Math.min(520, flip ? rect.top - 14 : below)),
    });
  };

  useEffect(() => {
    if (!open || isMobile) return;
    const close = () => setOpen(false);
    // Scrolling inside the menu itself must not dismiss it.
    const onScroll = (e) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return;
      close();
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [open, isMobile]);

  useEffect(() => {
    if (!openSignal) return;
    const rect = (anchorRef?.current || btnRef.current)?.getBoundingClientRect();
    if (rect) place(rect);
    setOpen(true);
    if(anchorRef?.current?.getAttribute('data-player-tip')==='song-menu')window.dispatchEvent(new CustomEvent('public:player-tip-used',{detail:'song-menu'}));
  }, [openSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(()=>{
    if(!open)return;
    const root=dialogRef.current,trigger=btnRef.current;
    const candidates=()=>Array.from(root?.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),[tabindex]:not([tabindex="-1"])')||[]).filter(el=>el.tabIndex>=0&&el.getClientRects().length>0&&!el.closest('[aria-hidden="true"]'));
    const first=()=>{if(root?.isConnected)(root.querySelector('button[role="menuitem"]:not(:disabled)')||candidates()[0]||root).focus({preventScroll:true});};
    const frame=requestAnimationFrame(first);
    const key=event=>{
      if(event.key==="Escape"){event.preventDefault();event.stopPropagation();setOpen(false);return;}
      if(event.key!=="Tab"||!root)return;
      const items=candidates();
      if(!items.length){event.preventDefault();root.focus({preventScroll:true});return;}
      const target=wrappedTabTarget(items.length,items.indexOf(document.activeElement),event.shiftKey);
      if(target!==null){event.preventDefault();items[target].focus({preventScroll:true});}
    };
    window.addEventListener("keydown",key,true);
    return()=>{
      cancelAnimationFrame(frame);window.removeEventListener("keydown",key,true);
      requestAnimationFrame(()=>{if(!latestModal.current&&trigger?.isConnected&&(document.activeElement===document.body||root?.contains(document.activeElement)))trigger.focus({preventScroll:true});});
    };
  },[open]);

  if (!track) return null;

  const toggleOpen = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (open) return setOpen(false);
    if(anchorRef?.current?.getAttribute('data-player-tip')==='song-menu')window.dispatchEvent(new CustomEvent('public:player-tip-used',{detail:'song-menu'}));
    place(btnRef.current.getBoundingClientRect());
    setOpen(true);
  };

  const pick = async (item) => {
    if(item.disabled)return;
    if(!item.keepOpen)setOpen(false);
    try{await item.onClick?.();}catch(error){reportActionError(error,"Couldn’t complete this song action. Please try again.");}
  };

  const artistNames=artistReleaseNames(track.artist);
  const list = (
    <TrackMenuList standard={standard} manage={manage} extras={player.currentTrack?.id===track?.id?[...items,{icon:SlidersHorizontal,label:"Equalizer & sound",onClick:()=>setModal("sound")}]:items} onPick={pick} roomy={isMobile}>
      {artistNames.length>0&&artistNames.map(name=><ArtistReleaseFollow key={artistKey(name)} name={name} variant="menu"/>)}
    </TrackMenuList>
  );

  return (
    <div className={`relative shrink-0 ${className}`} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        title={track.title?`Options for ${track.title}`:"Song options"}
        data-song-menu-trigger
        style={{"--song-menu-default-size":appearance==="glass"?"44px":"36px"}}
        ref={btnRef} tabIndex={triggerTabIndex}
        onPointerDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onClick={toggleOpen}
        className={(appearance === "glass" ? `player-menu-glass ${buttonClassName || ""}` : buttonClassName || "p-2 rounded-full hover:bg-accent") + (anchorRef && appearance!=="glass" ? " song-card-options-button" : "")}
        aria-label="Track options" aria-description={track.title?"For "+track.title:undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        {variant === "plus" ? (
          <Plus size={size} className={open ? "rotate-45 transition-transform" : "transition-transform"} />
        ) : (
          <MoreHorizontal size={size} />
        )}
      </button>

      {open &&
        createPortal(
          <div ref={dialogRef} data-public-menu data-public-dialog role="dialog" aria-modal="true" aria-label="Song options" tabIndex={-1} className="fixed inset-0 z-[100]" onClick={(e) => { e.stopPropagation(); setOpen(false); }}>
            {isMobile ? (
              <>
                <div className="absolute inset-0 bg-black/60" />
                <div
                  className="song-menu-panel absolute inset-x-0 bottom-0 bg-popover text-popover-foreground rounded-t-3xl pt-3 max-h-[85dvh] overflow-y-auto overscroll-contain animate-in slide-in-from-bottom duration-200"
                  style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-foreground/20" />
                  <SheetHeader track={track} onClose={() => {setOpen(false);btnRef.current?.focus();}} />
                  {list}
                </div>
              </>
            ) : (
              <div
                ref={menuRef}
                className="song-menu-panel absolute bg-popover text-popover-foreground border border-border rounded-2xl shadow-2xl overflow-y-auto overscroll-contain"
                style={{ top: pos.top, bottom: pos.bottom, left: pos.left, width: MENU_WIDTH, maxHeight: pos.maxH }}
                onClick={(e) => e.stopPropagation()}
              >
                {list}
              </div>
            )}
          </div>,
          document.body
        )}

      {modal === "picker" && <PlaylistPickerModal track={track} onClose={() => setModal(null)} />}
      {modal === "sound" && <PlayerSoundDialog onClose={()=>setModal(null)} />}
      {modal === "report" && <ReportTrackDialog track={track} onClose={() => setModal(null)} />}
      {modal === "send" && <SendTrackModal track={track} onClose={() => setModal(null)} />}
    </div>
  );
}