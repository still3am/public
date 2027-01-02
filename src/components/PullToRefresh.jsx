import { useEffect, useRef, useState } from "react";
import { Loader2, ArrowDown } from "lucide-react";
import { atPullTop, pullTouch, pullDistance, completedPull } from "@/lib/pullRefreshGesture";

const THRESHOLD = 70;

/** @param {any} props */
export default function PullToRefresh({
  onRefresh,
  disabled = false,
  showRefreshIndicator = true,
  children,
  className = "",
}) {
  const gesture = useRef(null);
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const pullRef = useRef(0);
  const refreshingRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  const rootRef = useRef(null);
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);

  // Kept-alive tabs stay mounted while hidden — an invisible page must never
  // react to (or refresh on) a pull gesture that belongs to the visible one.
  const isVisible = () => !!rootRef.current && rootRef.current.offsetParent !== null && !document.hidden;

  onRefreshRef.current=onRefresh;

  useEffect(()=>{
    if(disabled){gesture.current=null;pullRef.current=0;setPull(0);return;}
    const cancel=()=>{window.removeEventListener("touchmove",onMove);gesture.current=null;if(!refreshingRef.current){pullRef.current=0;setPull(0);}};
    const onStart=event=>{
      const root=rootRef.current,target=event.target;
      // An additional touch anywhere on the screen cancels the pending gesture.
      if(gesture.current){cancel();return;}
      if(!isVisible()||!root?.contains(target)||event.touches.length!==1||!atPullTop(target)||refreshingRef.current)return;
      if(target instanceof Element&&target.closest('button,a,input,textarea,select,[role="button"],[role="checkbox"],[role="dialog"],[data-rfd-drag-handle-draggable-id],[data-horizontal-scroll]'))return;
      const touch=event.touches[0];
      gesture.current={id:touch.identifier,x:touch.clientX,y:touch.clientY,target};
      window.addEventListener("touchmove",onMove,{passive:false});
    };
    const onMove=event=>{
      const start=gesture.current;
      if(!start||refreshingRef.current)return;
      if(!isVisible()||!rootRef.current?.contains(start.target)||!atPullTop(start.target)){cancel();return;}
      const result=pullDistance(start,pullTouch(event.touches,start.id),THRESHOLD);
      if(result.cancel){cancel();return;}
      if(result.pull>0&&event.cancelable)event.preventDefault();
      pullRef.current=result.pull;setPull(result.pull);
    };
    const onEnd=async event=>{
      const start=gesture.current;
      const reached=completedPull(start,event,pullRef.current,THRESHOLD)&&isVisible()&&rootRef.current?.contains(start.target)&&atPullTop(start.target);
      window.removeEventListener("touchmove",onMove);gesture.current=null;
      if(!reached||refreshingRef.current||!onRefreshRef.current){if(!refreshingRef.current){pullRef.current=0;setPull(0);}return;}
      refreshingRef.current=true;setRefreshing(true);setPull(THRESHOLD);
      try{await onRefreshRef.current();}catch{/* Keep the loaded page available after a failed refresh. */}
      finally{refreshingRef.current=false;pullRef.current=0;if(mounted.current){setRefreshing(false);setPull(0);}}
    };
    const visibility=()=>{if(document.hidden)cancel();};
    window.addEventListener('touchstart',onStart,{passive:true});window.addEventListener('touchend',onEnd,{passive:true});window.addEventListener('touchcancel',cancel,{passive:true});
    window.addEventListener('blur',cancel);window.addEventListener('resize',cancel);document.addEventListener('visibilitychange',visibility);
    return()=>{gesture.current=null;pullRef.current=0;window.removeEventListener('touchstart',onStart);window.removeEventListener('touchmove',onMove);window.removeEventListener('touchend',onEnd);window.removeEventListener('touchcancel',cancel);window.removeEventListener('blur',cancel);window.removeEventListener('resize',cancel);document.removeEventListener('visibilitychange',visibility);};
  },[disabled]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {!disabled && (refreshing ? showRefreshIndicator : pull > 0) && (
        <div
          className="grid place-items-center text-foreground/60 overflow-hidden transition-[height] duration-150 ease-out motion-reduce:transition-none"
          style={{
            height: `${pull}px`,
            opacity: refreshing ? 1 : Math.min(1, pull / THRESHOLD),
          }}
        >
          {refreshing ? (
            <Loader2 size={22} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          ) : (
            <ArrowDown
              size={22}
              aria-hidden="true" className="transition-transform motion-reduce:transition-none"
              style={{
                transform: `rotate(${(pull / THRESHOLD) * 180}deg)`,
              }}
            />
          )}
        </div>
      )}
      {children}
    </div>
  );
}