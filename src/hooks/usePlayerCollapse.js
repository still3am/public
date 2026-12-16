import {useEffect,useRef} from "react";

export function usePlayerCollapse(onClose){
  const screen=useRef(null), drag=useRef(null), motion=useRef(null);
  const closing=useRef(false), blockClick=useRef(false);
  const close=useRef(onClose);
  close.current=onClose;
  const reduced=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function draw(y){
    const node=screen.current;
    if(!node)return;
    const progress=Math.min(1,y/Math.max(1,node.clientHeight));
    node.style.transform=y ? `translate3d(0,${y}px,0) scale(${1-.12*progress})` : "";
    node.style.borderRadius=y ? Math.min(32,y*.24)+"px" : "";
    node.style.opacity=y ? String(1-.32*progress) : "";
  }
  function finish(collapse, speed=0){
    if(closing.current)return;
    const node=screen.current;
    const y=drag.current?.y || 0;
    drag.current=null;
    if(!node)return;
    if(reduced() || !node.animate || (!y && !collapse)){
      draw(0);
      if(collapse){window.dispatchEvent(new CustomEvent("public:player-tip-used",{detail:"collapse"}));close.current();}
      return;
    }
    closing.current=collapse;
    const frame=()=>({transform:node.style.transform || "translate3d(0,0,0) scale(1)",opacity:node.style.opacity || "1",borderRadius:node.style.borderRadius || "0px"});
    const from=frame();
    draw(0);
    const frames=collapse ? [from,{transform:"translate3d(0,100%,0) scale(.86)",opacity:0,borderRadius:"34px"}] :
      [{...from,easing:"cubic-bezier(.2,.7,.3,1)"},{transform:`translate3d(0,-${Math.min(7,y*.075)}px,0) scale(1)`,opacity:1,borderRadius:"0px",offset:.52,easing:"ease-in-out"},frame()];
    const animation=node.animate(frames,{duration:collapse ? Math.max(190,310-Math.max(0,speed)*65) : Math.min(355,235+y*.9),easing:collapse?"cubic-bezier(.27,.55,.36,1)":"linear",fill:"forwards"});
    motion.current=animation;
    animation.onfinish=()=>{
      if(motion.current!==animation)return;
      if(collapse){window.dispatchEvent(new CustomEvent("public:player-tip-used",{detail:"collapse"}));close.current();}
      else {animation.cancel();motion.current=null;}
    };
  }
  useEffect(()=>{
    const reset=()=>{
      if(closing.current || !drag.current)return;
      if(document.hidden){motion.current?.cancel();motion.current=null;drag.current=null;draw(0);}
      else finish(false);
    };
    window.addEventListener("blur",reset);
    document.addEventListener("visibilitychange",reset);
    return ()=>{
      window.removeEventListener("blur",reset);
      document.removeEventListener("visibilitychange",reset);
      motion.current?.cancel();
      motion.current=null;
    };
  },[]);
  const handlers={
    onTouchStart(e){
      if(closing.current)return;
      if(e.touches.length!==1){if(drag.current)finish(false);return;}
      blockClick.current=false;
      if(e.target.closest("button,a,input,[role=slider],.full-player-art,[role=menu]"))return;
      const t=e.touches[0];
      drag.current={x0:t.clientX,y0:t.clientY,last:t.clientY,time:performance.now(),speed:0,y:0,offset:0};
    },
    onTouchMove(e){
      const d=drag.current;
      if(!d)return;
      if(e.touches.length!==1){finish(false);return;}
      const t=e.touches[0],dy=t.clientY-d.y0,dx=Math.abs(t.clientX-d.x0);
      if(!d.active){
        if(Math.max(dx,Math.abs(dy))<8)return;
        if(dy<=dx){drag.current=null;return;}
        if(motion.current){
          // Read the translation independently of scale and transform origin.
          const matrix=getComputedStyle(screen.current).transform;
          d.offset=matrix==="none" ? 0 : new DOMMatrixReadOnly(matrix).m42;
          motion.current.cancel();motion.current=null;
        }
        d.active=true;
        blockClick.current=true;
      }
      const now=performance.now();
      const v=(t.clientY-d.last)/Math.max(8,now-d.time);
      // Weight samples by elapsed time so 60 Hz and 120 Hz drags settle alike.
      const weight=1-Math.exp(-Math.max(1,now-d.time)/14);
      d.speed+=weight*(v-d.speed);
      d.time=now;d.last=t.clientY;
      const travel=Math.max(0,dy-8+d.offset);
      const knee=Math.max(160,window.innerHeight*.38);
      d.y=travel<=knee ? travel : knee+knee*.8*Math.tanh((travel-knee)/(knee*.8));
      if(!reduced())draw(d.y);
    },
    onTouchEnd(e){
      const d=drag.current;
      if(!d)return;
      const t=e.changedTouches[0];
      if(!d.active || !t || e.touches.length){finish(false);return;}
      const dy=t.clientY-d.y0,dx=Math.abs(t.clientX-d.x0);
      const elapsed=performance.now()-d.time;
      const speed=t.clientY===d.last ? d.speed*Math.exp(-elapsed/85) : (t.clientY-d.last)/Math.max(8,elapsed);
      const threshold=Math.min(150,Math.max(96,window.innerHeight*.145));
      finish(dy>dx && speed>-.45 && (dy>=threshold || (dy>=48 && speed>.72)),Math.max(0,speed));
    },
    onTouchCancel(){if(drag.current)finish(false);},
    onClickCapture(e){if(blockClick.current && e.detail){e.preventDefault();e.stopPropagation();blockClick.current=false;}}
  };
  return {screen,handlers};
}
