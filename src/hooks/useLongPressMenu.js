import {useTouchSongMenu} from './useTouchSongMenu';
import { useRef, useState, useEffect } from "react";

/**
 * Touch long-press that opens a TrackOptionsMenu. Spread `handlers` on the card,
 * pass `ref` / `signal` to the menu (anchorRef / openSignal), and call
 * `consumeLongPress()` at the top of click handlers so the release after a
 * long-press doesn't also trigger play/navigation.
 */
export function useLongPressMenu(disabled = false, { allowButtons = false, allowMouse = false, songShortcuts = false } = {}) {
  const ref = useRef(null);
  const timer = useRef(null);
  const fired = useRef(false);
  const [signal, setSignal] = useState(0);
  const origin=useRef(null);
  useTouchSongMenu(ref,disabled);

  const cancel=()=>{clearTimeout(timer.current);origin.current=null;};
  useEffect(()=>{cancel();fired.current=false;if(disabled)setSignal(0);return cancel;},[disabled]);
  const start = (e) => {
    fired.current=false;cancel();
    if (disabled || e.isPrimary === false || (!allowMouse && e.pointerType === "mouse")) return;
    if (allowMouse && e.button !== 0) return;
    if(e.target instanceof Element&&(e.target.closest('input,textarea,select,[data-song-menu-trigger],[data-rfd-drag-handle-draggable-id]')||(!allowButtons&&e.target.closest('button'))))return;
    origin.current={x:e.clientX,y:e.clientY};
    timer.current = setTimeout(() => {
      if(!ref.current?.isConnected||!ref.current.getClientRects().length)return;
      fired.current = true;
      navigator.vibrate?.(15);
      setSignal((n) => n + 1);
    }, 450);
  };
  const consumeLongPress = () => {
    const was = fired.current;
    fired.current = false;
    return was;
  };

  const openOptions = (event) => {
    if (!songShortcuts || disabled || event.defaultPrevented ||
        !event.currentTarget.contains(event.target) ||
        event.target.closest?.('input,textarea,select,[contenteditable=true],[data-song-menu-trigger]')) return;
    event.preventDefault();
    event.stopPropagation();
    cancel();
    setSignal(n => n + 1);
  };

  return {
    ref,
    signal,
    consumeLongPress,
    handlers: {
      'data-player-tip':disabled?undefined:'song-menu',
      onPointerDown: start,
      onPointerUp: cancel,
      onPointerMove:event=>{const start=origin.current;if(start&&Math.hypot(event.clientX-start.x,event.clientY-start.y)>10)cancel();},
      onPointerCancel: cancel,
      onContextMenu: event=>{
        if(!songShortcuts){event.preventDefault();return;}
        if(disabled || !event.currentTarget.contains(event.target))return;
        if(event.nativeEvent?.pointerType==="touch" || origin.current || fired.current){
          event.preventDefault();
          return;
        }
        if(event.target.closest?.("a"))return;
        openOptions(event);
      },
      onKeyDownCapture: event=>{
        if(!event.repeat && (event.key==="ContextMenu" || (event.shiftKey && event.key==="F10")))openOptions(event);
      },
    },
  };
}