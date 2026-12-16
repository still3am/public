import {useEffect,useRef,useState} from 'react';
import {Heart,ThumbsDown,Undo2} from 'lucide-react';
import {useAuth} from '@/lib/AuthContext';
import {base44} from '@/api/base44Client';
import {readLikeState,setLikeState} from '@/lib/likeActions';
import {withReadTimeout} from '@/lib/readTimeout';
import {Popover,PopoverAnchor,PopoverContent} from '@/components/ui/popover';
import {getUserMusicPreferences,setDisliked} from '@/lib/userGenres';
import './track-favorite.css';

export default function TrackFavoriteButton({trackId,className=''}){
 const {user}=useAuth(),uid=user?.id,key=(uid||'guest')+':'+trackId;
 const [state,setState]=useState({key:'',liked:false,ready:false,loading:false,busy:false,error:''}),[retry,setRetry]=useState(0);
 const identity=useRef(key),alive=useRef(true),lock=useRef('');identity.current=key;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
  let live=true,version=0;
  const load=async()=>{
   const request=++version;
   setState({key,liked:false,ready:!uid,loading:!!uid,busy:false,error:''});
   if(!uid||!trackId)return;
   try{const liked=await withReadTimeout(readLikeState(base44,uid,trackId));if(live&&request===version)setState({key,liked,ready:true,loading:false,busy:false,error:''});}
   catch{if(live&&request===version)setState({key,liked:false,ready:false,loading:false,busy:false,error:''});}
  };
  const changed=event=>{if(event.detail?.uid!==uid||event.detail?.trackId!==trackId||typeof event.detail?.liked!=='boolean')return;version++;if(live){setState({key,liked:event.detail.liked,ready:true,loading:false,busy:false,error:''});if(event.detail.liked)setDislike(false);}};
  load();window.addEventListener('likes:changed',changed);window.addEventListener('online',load);
  return()=>{live=false;version++;window.removeEventListener('likes:changed',changed);window.removeEventListener('online',load);};
 },[key,uid,trackId,retry]);
 const [menu,setMenu]=useState(false),[disliked,setDislike]=useState(false),[feedbackBusy,setFeedbackBusy]=useState(false);
 const heart=useRef(null);
 const press=useRef({timer:null,consumed:false,x:0,y:0});
 const cancelPress=()=>{clearTimeout(press.current.timer);press.current.timer=null;};
 useEffect(()=>{let live=true;cancelPress();setMenu(false);setDislike(false);setFeedbackBusy(false);
  const load=()=>{if(uid)getUserMusicPreferences(uid).then(p=>{if(live)setDislike(p.disliked_track_ids.includes(trackId));}).catch(()=>{});};
  load();window.addEventListener('preferences:changed',load);return()=>{live=false;cancelPress();window.removeEventListener('preferences:changed',load);};
 },[uid,trackId]);
 async function feedback(){
  if(!uid){base44.auth.redirectToLogin(window.location.href);return;}
  if(feedbackBusy)return;setFeedbackBusy(true);const started=key;
  try{
   // A negative recommendation is independent of LibraryItem and playlists.
   // Clear a heart first, so partial failures never leave conflicting states.
   if(!disliked)await setLikeState(base44,uid,trackId,false);
   await setDisliked(uid,trackId,!disliked);
   if(identity.current===started)setDislike(!disliked);
  }catch{if(identity.current===started)setState(old=>({...old,error:'Couldn’t save your preference. Try again.'}));}
  finally{if(identity.current===started)setFeedbackBusy(false);}
 }
 const current=state.key===key?state:{liked:false,ready:false,loading:!!uid,busy:false,error:''};
 async function toggle(){
  if(!uid){base44.auth.redirectToLogin(window.location.href);return;}
  if(current.loading||lock.current===key)return;
  if(!current.ready){setRetry(v=>v+1);return;}
  lock.current=key;const started=key;
  setState(old=>({...old,busy:true,error:''}));
  try{const result=await setLikeState(base44,uid,trackId,!current.liked);if(alive.current&&identity.current===started){setState({key:started,liked:result.liked,ready:true,loading:false,busy:false,error:''});if(result.liked)setDislike(false);}}
  catch{if(alive.current&&identity.current===started)setState(old=>({...old,busy:false,error:'Couldn’t save your favorite. Please try again.'}));}
  finally{if(lock.current===started)lock.current='';}
 }
 const label=uid&&!current.loading&&!current.ready?'Retry favorite status':current.liked?'Remove from favorites':'Add to favorites';
 return <span className={'track-favorite '+className}>
  <button type="button" className="track-favorite-button" ref={heart} disabled={!trackId||current.loading||current.busy} aria-label={label+(disliked?'. Recommend less is active':'')} title={label+' · Hold for preferences'} aria-pressed={current.ready?current.liked:false} aria-busy={current.loading||current.busy} onPointerDown={e=>{if(e.button!==0)return;press.current={timer:null,consumed:false,x:e.clientX,y:e.clientY};press.current.timer=setTimeout(()=>{press.current.consumed=true;setMenu(true);},500);}}
   onPointerMove={e=>{if(Math.hypot(e.clientX-press.current.x,e.clientY-press.current.y)>10)cancelPress();}}
   onPointerUp={cancelPress} onPointerCancel={cancelPress} onPointerLeave={cancelPress}
   onContextMenu={e=>{e.preventDefault();cancelPress();press.current.consumed=true;setMenu(true);}}
   onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')press.current.consumed=false;if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')||e.key==='ArrowDown'){e.preventDefault();setMenu(true);}}}
   onClick={()=>{cancelPress();if(press.current.consumed){press.current.consumed=false;return;}return toggle();}}><Heart size={18} strokeWidth={1.8} fill={current.liked?'currentColor':'none'}/></button>
  <Popover open={menu} onOpenChange={setMenu}><PopoverAnchor asChild><button type="button" className="preference-access" aria-label="Song recommendation preferences" aria-haspopup="dialog" aria-expanded={menu} onClick={()=>setMenu(true)}><ThumbsDown size={12}/></button></PopoverAnchor>
   <PopoverContent className="song-preference-menu" onCloseAutoFocus={event=>{event.preventDefault();heart.current?.focus();}} side="top" align="end" aria-label="Song preferences">
    <button type="button" disabled={feedbackBusy} onClick={feedback}>{disliked?<Undo2 size={18}/>:<ThumbsDown size={18}/>}<span>{disliked?'Undo recommend less':'Recommend less'}</span></button>
    <p>{disliked?'You’ll hear this less in recommendations.':'Private feedback. Your saved music stays saved.'}</p>
   </PopoverContent></Popover>
  {disliked&&<ThumbsDown className="track-disliked-mark" size={10} aria-label="Recommend less active"/>}
  {current.error&&<span className="track-favorite-error" role="status">{current.error}</span>}
 </span>;
}
