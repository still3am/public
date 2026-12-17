import {Heart,MessageCircle,Share2,MoreHorizontal,Play,Pause,Volume2,VolumeX,Loader2} from 'lucide-react';

export function ReelHeart({liked,count=0,disabled,onClick}){
 return <button type="button" className="reel-action-button" aria-pressed={!!liked} disabled={disabled} onClick={onClick} aria-label={liked?'Unlike update':'Like update'}><Heart size={24} fill={liked?'currentColor':'none'}/><span>{count}</span></button>;
}
export function ReelPlayback({playing,loading,disabled,muted,onToggle,onMute}){
 return <>
  <button type="button" className="reel-action-button" onClick={onToggle} disabled={disabled||loading} aria-label={playing?'Pause':'Play'}>{loading?<Loader2 size={22} className="animate-spin"/>:playing?<Pause size={22} fill="currentColor"/>:<Play size={22} fill="currentColor"/>}</button>
  {onMute&&<button type="button" className="reel-action-button" onClick={onMute} aria-label={muted?'Unmute':'Mute'}>{muted?<VolumeX size={21}/>:<Volume2 size={21}/>}</button>}
 </>;
}
export function ReelDiscussion({id,open,onClick}){
 return <button type="button" className="reel-action-button" id={id} aria-label="Comments" aria-expanded={!!open} onClick={onClick}><MessageCircle size={25}/></button>;
}
export function ReelShare({disabled,onClick}){
 return <button type="button" className="reel-action-button" disabled={disabled} onClick={onClick} aria-label="Share update"><Share2 size={24}/></button>;
}
export function ReelMenu({children}){
 return <details className="reel-menu" onKeyDown={event=>{if(event.key!=='Escape'||!event.currentTarget.open)return;event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus();}} onClick={event=>{if(event.target.closest?.('button,a'))event.currentTarget.open=false;}}>
  <summary aria-label="More options"><MoreHorizontal size={25}/></summary><div>{children}</div>
 </details>;
}
