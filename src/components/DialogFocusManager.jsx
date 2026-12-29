import {useEffect} from 'react';
export default function DialogFocusManager(){
 useEffect(()=>{
  let current=null,lastFocused=document.activeElement,previousFocused=null,frame=0;
  const openers=new WeakMap();
  let isolated=[];
  const releaseIsolation=()=>{for(const el of isolated)el.removeAttribute('inert');isolated=[];};
  function isolateStudio(dialog){
   const hide=el=>{if(el instanceof HTMLElement&&!el.hasAttribute('inert')){el.setAttribute('inert','');isolated.push(el);}};
   const player=dialog?.closest('.full-player-screen');
   if(player){
    // This overlay lives in the main app, so isolate sibling navigation,
    // page controls and the underlying dock rather than the app itself.
    for(let child=player,parent=player.parentElement;parent&&parent!==document.body;child=parent,parent=parent.parentElement){
     for(const sibling of parent.children){if(sibling!==child)hide(sibling);}
     if(parent.classList.contains('public-app'))break;
    }
    if(dialog!==player&&dialog.classList.contains('queue-library-picker')){
     // The song picker only covers the queue side panel. Hide the old queue
     // controls, while the separate artwork remains visible and readable.
     for(const sibling of dialog.parentElement?.children||[]){if(sibling!==dialog)hide(sibling);}
    }
    return;
   }
   const studio=dialog?.closest('.playlist-studio-overlay');if(!studio)return;
   // Studio is portaled outside the main app; hide its background from screen readers and keyboard.
   document.querySelectorAll('.public-app').forEach(el=>{if(!el.contains(studio))hide(el);});
   // The Add songs picker sits inside Studio. Isolate the controls it covers,
   // without disabling the active nested picker or unrelated portal content.
   if(dialog!==studio&&dialog.classList.contains('queue-library-picker')){
    for(const sibling of dialog.parentElement?.children||[]){if(sibling!==dialog)hide(sibling);}
   }
  }
  const visible=()=>[...document.querySelectorAll('[role="dialog"]')].filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
  const controls=dialog=>[...dialog.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex="0"]')].filter(el=>el.getClientRects().length&&!el.closest('[inert]'));
  const focus=e=>{previousFocused=lastFocused;lastFocused=e.target;};
  // Share the visible dialog scan with Flow, including retained, hidden pages.
  const setFlowCovered=covered=>{
   const root=document.documentElement;
   if(root.hasAttribute('data-public-flow-covered')===covered)return;
   root.toggleAttribute('data-public-flow-covered',covered);
   document.dispatchEvent(new Event('public:flow-visibility'));
  };
  const update=()=>{
   frame=0;const dialogs=visible(),top=dialogs.at(-1),next=top?.hasAttribute('data-public-dialog')?top:null;
   // Keep the player mounted so its portaled menus and audio session survive.
   // Count only visible overlays: inactive retained tabs must not hide it.
   const menuOpen=[...document.querySelectorAll('[data-public-menu],[role="menu"],[role="listbox"]')].some(el=>el.getAttribute('aria-hidden')!=='true'&&el.getAttribute('data-state')!=='closed'&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
   document.documentElement.toggleAttribute('data-public-overlay-open',dialogs.length>0||menuOpen);
   setFlowCovered(dialogs.some(el=>el.hasAttribute('data-public-dialog')||el.getAttribute('aria-modal')==='true'));
   if(next===current)return;
   releaseIsolation();
   if(current&&!dialogs.includes(current)){
    const opener=openers.get(current);openers.delete(current);
    if(opener?.isConnected&&opener.getClientRects().length)opener.focus();
   }
   current=next;
   if(!current)return;
   if(!openers.has(current)){const active=document.activeElement;openers.set(current,current.contains(active)?previousFocused:active);}
   if(!current.contains(document.activeElement))(controls(current)[0]||current).focus();
   isolateStudio(current);
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(update);};
  const key=e=>{
   if(!current||visible().at(-1)!==current||e.key!=='Tab')return;
   const items=controls(current);if(!items.length){e.preventDefault();current.focus();return;}
   const first=items[0],last=items.at(-1);
   if(e.shiftKey&&(document.activeElement===first||!current.contains(document.activeElement))){e.preventDefault();last.focus();}
   else if(!e.shiftKey&&(document.activeElement===last||!current.contains(document.activeElement))){e.preventDefault();first.focus();}
  };
  const observer=new MutationObserver(records=>{
   // Playback progress styles update frequently and do not affect overlay state.
   if(records.some(record=>record.type!=='attributes'||record.attributeName!=='style'||record.target.matches('[role="dialog"],[data-public-menu],[role="menu"],[role="listbox"]')||record.target.querySelector('[role="dialog"],[data-public-menu],[role="menu"],[role="listbox"]')))schedule();
  });observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style','hidden','aria-hidden','data-state','role','aria-modal','data-public-dialog','data-public-menu']});
  document.addEventListener('focusin',focus);document.addEventListener('keydown',key);update();
  return()=>{observer.disconnect();releaseIsolation();setFlowCovered(false);document.documentElement.removeAttribute('data-public-overlay-open');if(frame)cancelAnimationFrame(frame);document.removeEventListener('focusin',focus);document.removeEventListener('keydown',key);const opener=current&&openers.get(current);if(opener?.isConnected)opener.focus();};
 },[]);
 return null;
}
