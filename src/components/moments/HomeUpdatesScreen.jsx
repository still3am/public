import {lazy,Suspense,useLayoutEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {Link} from 'react-router-dom';
import {ChevronLeft,ChevronRight,X} from 'lucide-react';
import Avatar from '@/components/Avatar';
import {BrandMark} from '@/components/Logo';
import {updateSwipeDirection} from '@/lib/homeUpdates';
import './home-updates-screen.css';

const HomeMomentStage=lazy(()=>import('./HomeMomentStage'));
const PublicNotes=lazy(()=>import('@/components/profile/PublicNotes'));
const authorName=entry=>entry?.author?.display_name||entry?.author?.username||entry?.author?.full_name||'PUBLIC listener';
const isInteractive=target=>target?.closest?.('button,a,input,textarea,select,[contenteditable],video,[data-photo-swipe="true"]');

export default function HomeUpdatesScreen({entry,entries,current,loading,user,muted,onToggleMute,onClose,onStep,onSelect,onEdit}){
 const closeButton=useRef(null),body=useRef(null),touch=useRef(null);
 useLayoutEffect(()=>{closeButton.current?.focus({preventScroll:true});},[]);
 useLayoutEffect(()=>{if(body.current)body.current.scrollTop=0;},[entry?.key]);
 const siblings=entry?entries.filter(item=>item.userId===entry.userId):[];
 const position=siblings.findIndex(item=>item.key===entry?.key);
 const segments=siblings.slice(Math.max(0,position-5),Math.max(0,position-5)+11);
 const previous=entry?entries[current-1]:null,next=entry?entries[current+1]:null;
 function keyDown(event){
  if(event.defaultPrevented||!event.currentTarget.contains(event.target)||event.target.closest?.('input,textarea,select,[contenteditable]'))return;
  if(event.key==='Escape'){event.preventDefault();onClose();}
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
   event.preventDefault();onStep(event.key==='ArrowLeft'?-1:1);
  }
 }
 function startTouch(event){
  touch.current=null;
  if(event.touches.length!==1||isInteractive(event.target))return;
  const t=event.touches[0];touch.current={x:t.clientX,y:t.clientY,id:t.identifier};
 }
 function endTouch(event){
  const start=touch.current;touch.current=null;
  if(!start)return;
  const finish=Array.from(event.changedTouches).find(point=>point.identifier===start.id);
  const direction=finish?updateSwipeDirection(start,finish):0;
  if(direction)onStep(direction);
 }
 function side(item,direction){
  return <div className="update-adjacent" data-direction={direction<0?'previous':'next'}>
   {item&&<button type="button" onClick={()=>onStep(direction)} aria-label={direction<0?'Previous update':'Next update'}>
    {direction<0?<ChevronLeft size={22}/>:<ChevronRight size={22}/>}
    <Avatar user={item.author} size={40} showBadge={false} active={false}/><span><small>{direction<0?'Previous':'Up next'}</small><strong>{authorName(item)}</strong></span>
   </button>}
  </div>;
 }
 return createPortal(<main className="public-updates-screen" aria-label="PUBLIC updates" onKeyDown={keyDown}>
  <div className="update-screen-wordmark"><BrandMark /></div>
  <div className="update-theater">
   {side(previous,-1)}
   <article className="update-story" data-kind={entry?.kind??'empty'} onTouchStart={startTouch} onTouchEnd={endTouch} onTouchCancel={()=>{touch.current=null;}}>
    <header className="update-story-header">
     {entry&&<div className="update-story-segments" role="group" aria-label={`Update ${position+1} of ${siblings.length} from ${authorName(entry)}`}>{segments.map(item=><button key={item.key} type="button" data-viewed={siblings.indexOf(item)<position} aria-current={item.key===entry.key?'step':undefined} aria-label={`Show ${item.kind} ${siblings.indexOf(item)+1}`} onClick={()=>onSelect(item.key)}><span/></button>)}</div>}
     <div className="update-story-byline">
      {entry?<Link className="update-story-author" to={`/profile/${encodeURIComponent(entry.userId)}`}><Avatar user={entry.author} size={36} showBadge={false} active={false}/><span><strong>{authorName(entry)}</strong><small>{entry.kind==='note'?'Note':'Moment'}</small></span></Link>:<strong>Latest updates</strong>}
      <button ref={closeButton} className="update-close" type="button" onClick={onClose} aria-label="Close updates and return home"><X size={24}/></button>
     </div>
    </header>
    <div className="update-story-body" ref={body}>
     {entry?<Suspense fallback={<p className="update-story-status" role="status">Opening {entry.kind}…</p>}>
      {entry.kind==='note'?<PublicNotes key={entry.key} profileId={entry.userId} isOwn={entry.userId===user?.id} presentation="home-inline" homeNote={entry.note} onEdit={onEdit}/>:<HomeMomentStage key={entry.key} id={entry.postId} user={user} muted={muted} onToggleMute={onToggleMute}/>}
     </Suspense>:<p className="update-story-status" role="status">{loading?'Opening updates…':'This update isn’t available anymore.'}</p>}
    </div>
    {entry&&<nav className="update-story-navigation" aria-label="Browse updates">
     <button type="button" aria-label="Previous update" onClick={()=>onStep(-1)} disabled={!previous}><ChevronLeft size={23}/></button>
     <output aria-live="polite">{current+1} of {entries.length}</output>
     <button type="button" aria-label="Next update" onClick={()=>onStep(1)} disabled={!next}><ChevronRight size={23}/></button>
    </nav>}
   </article>
   {side(next,1)}
  </div>
 </main>,document.body);
}
