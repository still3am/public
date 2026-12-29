import {useEffect,useRef,useState} from 'react';
import {startReactionPress} from '@/lib/reactionPress';
import {Heart,MessageCircle,Share2,MoreHorizontal,Play,Pause,Volume2,VolumeX} from 'lucide-react';

export function ReelHeart({liked,count=0,reaction='',disabled,onClick,onHold,open=false}){
 const press=useRef(null),suppressClick=useRef(false);
 function cancel(){press.current?.cancel();press.current=null;}
 useEffect(()=>()=>press.current?.cancel(),[]);
 useEffect(()=>{if(disabled||!onHold)press.current?.cancel();},[disabled,!!onHold]);
 return <button type="button" className="reel-action-button reel-heart-button" aria-pressed={!!liked} disabled={disabled} aria-haspopup={onHold?'dialog':undefined} aria-expanded={onHold?open:undefined}
  onPointerDown={event=>{if(!event.isPrimary||event.button!==0)return;cancel();suppressClick.current=false;if(onHold)press.current=startReactionPress(event,()=>{suppressClick.current=true;onHold();});}}
  onPointerMove={event=>press.current?.move(event)} onPointerUp={cancel} onPointerCancel={cancel} onPointerLeave={cancel} onBlur={cancel}
  onContextMenu={event=>{if(onHold)event.preventDefault();}}
  onKeyDown={event=>{if(onHold&&(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10'))){event.preventDefault();onHold();}}}
  onClick={event=>{if(event.detail!==0&&suppressClick.current){suppressClick.current=false;return;}onClick?.();}}
  aria-label={liked?'Unlike update':'Like update'}>{reaction&&reaction!=='❤️'?<span className="reel-selected-emoji" aria-label={'Your reaction '+reaction}>{reaction}</span>:<Heart size={24} fill={liked?'currentColor':'none'}/>}<span>{count}</span></button>;
}
export function ReelPlayback({playing,loading,disabled,muted,onToggle,onMute}){
 return <>
  <button type="button" className="reel-action-button reel-transport-button" onClick={onToggle} disabled={disabled} aria-busy={loading||undefined} aria-label={playing?'Pause':'Play'}>{playing?<Pause size={22} fill="currentColor"/>:<Play size={22} fill="currentColor"/>}</button>
  {onMute&&<button type="button" className="reel-action-button reel-transport-button" onClick={onMute} aria-label={muted?'Unmute':'Mute'}>{muted?<VolumeX size={21}/>:<Volume2 size={21}/>}</button>}
 </>;
}
export function ReelDiscussion({id,open,onClick}){
 return <button type="button" className="reel-action-button" id={id} aria-label="Comments" aria-expanded={!!open} onClick={onClick}><MessageCircle size={25}/></button>;
}
export function ReelShare({disabled,onClick}){
 return <button type="button" className="reel-action-button" disabled={disabled} onClick={onClick} aria-label="Share update"><Share2 size={24}/></button>;
}
export function ReelMenu({children}){
 const menu=useRef(null),[open,setOpen]=useState(false);
 useEffect(()=>{
  const details=menu.current;
  if(!details||!open)return;
  const closeOutside=event=>{if(details.open&&!details.contains(event.target))details.open=false;};
  const closeOnFeedScroll=event=>{if(details.open&&event.target instanceof Element&&event.target.contains(details)&&event.target!==details)details.open=false;};
  document.addEventListener('pointerdown',closeOutside,true);
  document.addEventListener('focusin',closeOutside,true);
  document.addEventListener('scroll',closeOnFeedScroll,true);
  return()=>{document.removeEventListener('pointerdown',closeOutside,true);document.removeEventListener('focusin',closeOutside,true);document.removeEventListener('scroll',closeOnFeedScroll,true);};
 },[open]);
 return <details ref={menu} onToggle={event=>setOpen(event.currentTarget.open)} className="reel-menu" onKeyDown={event=>{if(event.key!=='Escape'||!event.currentTarget.open)return;event.preventDefault();event.stopPropagation();event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus({preventScroll:true});}} onClick={event=>{const action=event.target.closest?.('button,a');if(!action)return;event.currentTarget.open=false;if(event.detail===0&&action.matches('[data-pm-save]'))event.currentTarget.querySelector('summary')?.focus({preventScroll:true});}}>
  <summary aria-label="More options"><MoreHorizontal size={25} aria-hidden="true"/></summary><div role="group" aria-label="Moment options">{children}</div>
 </details>;
}
