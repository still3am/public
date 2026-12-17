import {useEffect} from 'react';

// Touch screens have no hover. Reveal on deliberate contact, then fade after
// release. Movement cancels the cue so scrolling never lights up a list.
export function attachTouchSongMenu(node,view=window){
 let timer,origin;
 const hide=()=>{view.clearTimeout(timer);origin=null;node.removeAttribute('data-song-menu-touch');};
 const down=event=>{if(event.isPrimary===false||!['touch','pen'].includes(event.pointerType))return;hide();origin={x:event.clientX,y:event.clientY};node.setAttribute('data-song-menu-touch','true');};
 const move=event=>{if(origin&&Math.hypot(event.clientX-origin.x,event.clientY-origin.y)>10)hide();};
 const up=()=>{if(!origin)return;origin=null;timer=view.setTimeout(hide,2800);};
 const handlers={pointerdown:down,pointermove:move,pointerup:up,pointercancel:hide};
 for(const [name,handler] of Object.entries(handlers))node.addEventListener(name,handler,{passive:true});
 view.addEventListener('scroll',hide,{passive:true,capture:true});
 return()=>{hide();for(const [name,handler] of Object.entries(handlers))node.removeEventListener(name,handler);view.removeEventListener('scroll',hide,true);};
}
export function useTouchSongMenu(ref,disabled,key){
 useEffect(()=>{if(disabled||!ref.current)return;return attachTouchSongMenu(ref.current);},[ref,disabled,key]);
}
