import {useEffect,useRef,useState} from 'react';
import {Heart,ThumbsDown} from 'lucide-react';
import {useAuth} from '@/lib/AuthContext';
import {base44} from '@/api/base44Client';
import {readLikeState,setLikeState} from '@/lib/likeActions';
import {withReadTimeout} from '@/lib/readTimeout';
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
 const [holding,setHolding]=useState(false);
 const press=useRef({timer:null,consumed:false,x:0,y:0});
 const cancelPress=()=>{clearTimeout(press.current.timer);press.current.timer=null;setHolding(false);};
 useEffect(()=>{let live=true;cancelPress();setMenu(false);setDislike(false);setFeedbackBusy(false);
  const load=()=>{if(uid)getUserMusicPreferences(uid).then(p=>{if(live){setDislike(p.disliked_track_ids.includes(trackId));}}).catch(()=>{});};
  load();window.addEventListener('preferences:changed',load);return()=>{live=false;cancelPress();window.removeEventListener('preferences:changed',load);};
 },[uid,trackId]);
 function reveal(){if(disliked||feedbackBusy||current.busy)return;window.dispatchEvent(new CustomEvent('public:player-tip-used',{detail:'heart'}));return feedback();}
 async function feedback(){
  if(!uid){base44.auth.redirectToLogin(window.location.href);return;}
  if(feedbackBusy||lock.current===key)return;setMenu(!disliked);setFeedbackBusy(true);const started=key;
  try{
   // A negative recommendation is independent of LibraryItem and playlists.
   // Clear a heart first, so partial failures never leave conflicting states.
   if(!disliked)await setLikeState(base44,uid,trackId,false);
   await setDisliked(uid,trackId,!disliked);
   if(identity.current===started){setDislike(!disliked);setMenu(false);}
  }catch{if(identity.current===started){setMenu(false);setState(old=>({...old,error:'Couldn’t save your preference. Try again.'}));}}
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
 const thumb=disliked||menu;
 const label=thumb?(disliked?'Undo recommend less':'Saving recommend less'):uid&&!current.loading&&!current.ready?'Retry favorite status':current.liked?'Remove from favorites':'Add to favorites';
 return <span className={'track-favorite '+className}>
  <button type="button" className="track-favorite-button" data-player-tip="heart" data-thumb={thumb} data-holding={holding} disabled={!trackId||current.loading||current.busy||feedbackBusy} aria-label={label} title={thumb?'Undo recommend less':label+' · Hold to recommend less'} aria-description="Tap the heart to like. Hold it or press Shift+Enter to recommend less. Tap the thumbs-down to undo." aria-keyshortcuts="Shift+Enter" aria-pressed={thumb?disliked:current.ready&&current.liked} aria-busy={current.loading||current.busy||feedbackBusy}
   onPointerDown={e=>{if(e.button!==0||e.isPrimary===false)return;cancelPress();setHolding(true);press.current={timer:null,consumed:false,x:e.clientX,y:e.clientY};press.current.timer=setTimeout(()=>{press.current.consumed=true;setHolding(false);reveal();},500);}}
   onPointerMove={e=>{if(Math.hypot(e.clientX-press.current.x,e.clientY-press.current.y)>10)cancelPress();}}
   onPointerUp={cancelPress} onPointerCancel={cancelPress} onPointerLeave={cancelPress}
   onContextMenu={e=>{e.preventDefault();cancelPress();press.current.consumed=true;reveal();}}
   onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')press.current.consumed=false;if(e.key==='ContextMenu'||(e.shiftKey&&(e.key==='F10'||e.key==='Enter'))||e.key==='ArrowDown'){e.preventDefault();press.current.consumed=true;reveal();}}}
   onClick={()=>{cancelPress();if(press.current.consumed){press.current.consumed=false;return;}return disliked?feedback():toggle();}}>
    <span className="track-preference-glyph track-preference-heart" aria-hidden="true"><Heart size={20} strokeWidth={1.8} fill={current.liked?'currentColor':'none'}/></span>
    <span className="track-preference-glyph track-preference-thumb" aria-hidden="true"><ThumbsDown size={20} strokeWidth={1.8} fill={disliked?'currentColor':'none'}/></span>
  </button>
  {current.error&&<span className="track-favorite-error" role="status">{current.error}</span>}
 </span>;
}
