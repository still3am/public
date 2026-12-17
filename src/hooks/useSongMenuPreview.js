import {useEffect} from 'react';

// Show the existing menu trigger briefly when a card enters the viewport or
// receives a touch. Hover, keyboard focus and an open menu remain visible in CSS.
export function attachSongMenuPreview(node,view=window){
 let timer,observer;
 const reveal=()=>{node.setAttribute('data-song-menu-preview','true');view.clearTimeout(timer);timer=view.setTimeout(()=>node.removeAttribute('data-song-menu-preview'),3500);};
 const touch=event=>{if(event.isPrimary!==false&&event.pointerType!=='mouse')reveal();};
 node.addEventListener('pointerdown',touch,{passive:true});
 if(view.IntersectionObserver){observer=new view.IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){reveal();observer.disconnect();}},{threshold:.5});observer.observe(node);}else reveal();
 return()=>{observer?.disconnect();view.clearTimeout(timer);node.removeEventListener('pointerdown',touch);node.removeAttribute('data-song-menu-preview');};
}
export function useSongMenuPreview(ref,disabled=false,key){
 useEffect(()=>{if(disabled||!ref.current)return;return attachSongMenuPreview(ref.current);},[ref,disabled,key]);
}
