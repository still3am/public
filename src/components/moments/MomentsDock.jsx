import {useLayoutEffect} from "react";
import "./moments-dock.css";
const scopes=new Map([["discover","discover"],["following","following"],["mine","mine"]]);

// Decorate the existing, native Moments header without handling its gestures,
// visibility, focus, feed scrolling or tab actions. Its original tap-the-top
// reveal and auto-hide remain entirely owned by MomentsExperience.
export default function MomentsDock(){
 useLayoutEffect(()=>{
  let alive=true;
  const marked=new Map();
  const mark=(el,attr,value="")=>{
   if(!el)return;
   if(!marked.has(el))marked.set(el,new Map());
   const attrs=marked.get(el);
   if(!attrs.has(attr))attrs.set(attr,el.getAttribute(attr));
   if(el.getAttribute(attr)!==value)el.setAttribute(attr,value);
  };
  const find=()=>{
   if(!alive)return;
   const reels=document.querySelector(".moments-route .public-reels");
   const header=reels?.querySelector(".reels-header");
   const tabs=header?.querySelector(".reels-tabs");
   if(!header||!tabs)return;
   mark(header,"data-public-moments-nav");
   mark(tabs,"data-public-moments-tabs");
   for(const control of tabs.querySelectorAll("button,a")){
    const label=control.textContent.trim(),kind=scopes.get(label.toLowerCase());
    if(!kind)continue;
    mark(control,"data-public-moment-icon",kind);
    if(!control.hasAttribute("aria-label"))mark(control,"aria-label",label);
    if(!control.title)mark(control,"title",label);
   }
   mark(reels.querySelector(".reels-back")||reels.closest(".moments-route")?.querySelector(".reels-back"),"data-public-moments-action");
   mark(header.querySelector(".moment-primary"),"data-public-moments-action");
   // Discard detached feed tabs; React owns their removal.
   for(const el of marked.keys())if(!el.isConnected)marked.delete(el);
  };
  find();
  const observer=new MutationObserver(find);
  observer.observe(document.body,{childList:true,subtree:true});
  return ()=>{alive=false;observer.disconnect();for(const [el,attrs] of marked)if(el.isConnected)for(const [key,value] of attrs){if(value===null)el.removeAttribute(key);else el.setAttribute(key,value);}};
 },[]);
 return null;
}
