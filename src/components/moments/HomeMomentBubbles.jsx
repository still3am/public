import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {Plus,ChevronLeft,ChevronRight,Loader2,RefreshCw,MessageCircle,Disc3,UserRound,X} from 'lucide-react';
import Avatar from '@/components/Avatar';
import ScrollShelf from '@/components/ScrollShelf';
import {usePlayer} from '@/context/PlayerContext';
import {useSafety} from '@/context/SafetyContext';
import {momentsApi,momentError} from '@/lib/momentsApi';
import {recentMomentPeople,nextMomentDeadline} from '@/lib/momentStories';
import {homeUpdateDeck,homeUpdateEntries} from '@/lib/homeUpdates';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import './home-moment-stage.css';
import {withReadTimeout} from '@/lib/readTimeout';
import {useHomeNotes} from '@/hooks/useHomeNotes';
import './home-moment-bubbles.css';
const HomeMomentStage=lazy(()=>import('./HomeMomentStage'));
const PublicNotes=lazy(()=>import('@/components/profile/PublicNotes'));
const MomentComposer=lazy(()=>import('./MomentComposer'));
const label=author=>author?.username||author?.display_name||author?.full_name||'PUBLIC listener';
export default function HomeMomentBubbles({user}){
 const uid=user?.id,nav=useNavigate(),player=usePlayer(),{blocked}=useSafety();
 const followed=useHomeNotes(uid).filter(row=>!blocked.has(row.user_id));
 const [items,setItems]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[composer,setComposer]=useState(''),[now,setNow]=useState(Date.now);
 const [deck,setDeck]=useState([]),[selected,setSelected]=useState(''),[muted,setMuted]=useState(false);
 const lastTrigger=useRef(null),plusButton=useRef(null),stageTitle=useRef(null);
 const version=useRef(0),alive=useRef(true);
 const load=useCallback(async()=>{const request=++version.current;try{const result=await withReadTimeout(momentsApi('bubbles'),12000);if(alive.current&&request===version.current){setItems(result.items);setError('');setNow(Date.now());}}catch(e){if(alive.current&&request===version.current)setError(momentError(e));}finally{if(alive.current&&request===version.current)setLoading(false);}},[uid,blocked]);
 useEffect(()=>{alive.current=true;load();const refresh=()=>{if(!document.hidden)load();};const follow=event=>{if(event.detail?.uid&&event.detail.uid!==uid)return;if(event.detail?.following===false)setItems(old=>old.filter(row=>row.user_id!==event.detail.followingId));refresh();};const timer=setInterval(refresh,60000);window.addEventListener('moments:changed',refresh);window.addEventListener('follows:changed',follow);window.addEventListener('online',refresh);document.addEventListener('visibilitychange',refresh);return()=>{alive.current=false;version.current++;clearInterval(timer);window.removeEventListener('moments:changed',refresh);window.removeEventListener('follows:changed',follow);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',refresh);};},[uid,load]);
 useEffect(()=>{const seen=e=>{if(e.detail?.viewer_id!==uid)return;setItems(old=>old.map(person=>({...person,posts:person.posts.map(post=>post.id===e.detail.post_id?{...post,seen:true}:post)})));};window.addEventListener('moments:seen',seen);return()=>window.removeEventListener('moments:seen',seen);},[uid]);
 useEffect(()=>{const next=nextMomentDeadline(items.flatMap(person=>person.posts),now);if(!Number.isFinite(next))return;const timer=setTimeout(()=>setNow(Date.now()),Math.max(1,Math.min(60000,next-Date.now()+10)));return()=>clearTimeout(timer);},[items,now]);
 const moments=recentMomentPeople(items.filter(item=>!blocked.has(item.user_id)&&(item.user_id===uid||item.is_following===true)),uid,now);
 const followedById=new Map(followed.map(row=>[row.user_id,row]));
 const people=moments.map(row=>({...row,note:followedById.get(row.user_id)?.note}));
 const known=new Set(people.map(row=>row.user_id));
 people.push(...followed.filter(row=>!known.has(row.user_id)).map(row=>({...row,author:row.user_id===uid?user:row.author,posts:[]})));
 const own=people.find(row=>row.user_id===uid),shelfPeople=people.filter(row=>row.user_id!==uid);
 const currentEntries=new Map(people.flatMap(homeUpdateEntries).map(entry=>[entry.key,entry]));
 const available=deck.map(key=>currentEntries.get(key)).filter(Boolean);
 const current=available.findIndex(entry=>entry.key===selected);
 const shown=available[current];
 const personUpdates=shown?available.filter(entry=>entry.userId===shown.userId):[];
 useEffect(()=>{
  if(!selected||current>=0)return;
  const removed=deck.indexOf(selected);
  const remaining=new Set(available.map(entry=>entry.key));
  setSelected(deck.slice(removed+1).find(key=>remaining.has(key))||deck.slice(0,removed).reverse().find(key=>remaining.has(key))||'');
 },[selected,current,deck,available]);
 function open(person,event){
  const next=homeUpdateDeck(people,person.user_id);
  if(!next.start)return;
  lastTrigger.current=event?.currentTarget||null;setDeck(next.entries.map(entry=>entry.key));setSelected(next.start);
  globalThis.requestAnimationFrame?.(()=>stageTitle.current?.focus({preventScroll:true}));
 }
 function step(direction){const next=available[current+direction];if(next)setSelected(next.key);}
 function close(){setSelected('');globalThis.requestAnimationFrame?.(()=>lastTrigger.current?.focus({preventScroll:true}));}
 function create(mode='choose'){
  if(!uid){nav('/login?returnTo=%2F');return;}
  setSelected('');setComposer(mode);
 }
 function finishCompose(){setComposer('');globalThis.requestAnimationFrame?.(()=>plusButton.current?.focus({preventScroll:true}));}
 function avatar(person,owner=false){
  const hasMoment=!!person?.posts.length, note=person?.note, hasUpdate=hasMoment||!!note;
  const name=owner?'Your updates':label(person.author);
  const status=hasMoment&&note?'Note + Moment':hasMoment?'Moment':note?'Note':'';
  const summary=note?.caption?.trim()||note?.track?.title||status;
  const art=<><span className="moment-bubble-ring"><Avatar user={owner?user||{display_name:'You'}:person.author} size={62} showBadge={false} active={false} loading={owner?undefined:'lazy'}/>{note&&<span className="home-update-note-badge" aria-hidden="true">{note.emoji||<MessageCircle size={11}/>}</span>}</span><span className="home-update-label">{name}</span>{hasUpdate&&<span className="home-update-caption" aria-hidden="true">{summary}</span>}</>;
  if(owner&&!hasUpdate&&uid)return <Link className="moment-bubble home-update-avatar" to={`/profile/${encodeURIComponent(uid)}`} aria-label="View your profile">{art}</Link>;
  if(hasUpdate||owner)return <button type="button" className="moment-bubble home-update-avatar" aria-pressed={hasUpdate?shown?.userId===person.user_id:undefined} data-unseen={person?.has_unseen||undefined} aria-label={hasUpdate?`${name}, ${status}${person.has_unseen?', new Moment':''}`: 'Sign in to share'} onClick={event=>hasUpdate?open(person,event):create()}>{art}</button>;
  return <Link className="moment-bubble home-update-avatar" to={`/profile/${encodeURIComponent(person.user_id)}`} aria-label={`View ${name}’s profile`}>{art}</Link>;
 }
 return <section className="home-moment-bubbles home-updates" aria-labelledby="home-moments-title">
 <header><h2 id="home-moments-title">Latest updates</h2><Link to="/moments">All Moments<ChevronRight size={14}/></Link></header>
 <ScrollShelf className="moment-bubble-rail" label="Notes and Moments from people you follow" dragScroll>
  <div className="moment-bubble-item moment-bubble-own"><div className="moment-bubble-own-art">{avatar(own,true)}<button ref={plusButton} type="button" className="moment-bubble-add" onClick={()=>create()} aria-label="Share a Note or Moment"><Plus size={15}/></button></div></div>
  {loading&&!shelfPeople.length?Array.from({length:5},(_,index)=><div key={index} className="moment-bubble-skeleton" aria-hidden="true"/>):shelfPeople.map((person,index)=><div key={person.user_id} className="moment-bubble-item" style={{'--bubble-delay':Math.min(index,5)*25+'ms'}}>{avatar(person)}</div>)}
 </ScrollShelf>
 {loading&&<span className="sr-only" role="status">Loading updates</span>}{error&&<p className="moment-bubble-message" role="status">Couldn’t refresh Moments.<button type="button" onClick={load}><RefreshCw size={13}/>Retry</button></p>}
 {shown&&<section className="home-moment-stage home-update-stage" aria-label="Selected update" onKeyDown={event=>{if(event.key==='Escape'&&!event.defaultPrevented&&event.currentTarget.contains(event.target)){event.stopPropagation();close();}}}>
  <header className="home-stage-header"><div><h3 ref={stageTitle} tabIndex={-1}>{label(shown.author)}</h3><span>{shown.kind==='note'?'Note':'Moment'}</span></div><button type="button" onClick={close} aria-label="Close update"><X size={19}/></button></header>
  {personUpdates.length>1&&<div className="home-update-index" aria-label="Updates from this person">
   <button type="button" aria-pressed={shown.kind==='moment'} onClick={()=>setSelected(personUpdates.find(entry=>entry.kind==='moment').key)} hidden={!personUpdates.some(entry=>entry.kind==='moment')}>Moments</button>
   <button type="button" aria-pressed={shown.kind==='note'} onClick={()=>setSelected(personUpdates.find(entry=>entry.kind==='note').key)} hidden={!personUpdates.some(entry=>entry.kind==='note')}>Note</button>
  </div>}
  <Suspense fallback={<p className="home-stage-feedback" role="status">Opening update…</p>}>
   {shown.kind==='note'?<PublicNotes key={shown.key} profileId={shown.userId} isOwn={shown.userId===uid} presentation="home-inline" homeNote={shown.note} onEdit={()=>create('note')}/>:<HomeMomentStage key={shown.key} id={shown.postId} user={user} muted={muted} onToggleMute={()=>setMuted(value=>!value)}/>}
  </Suspense>
  <nav className="home-stage-actions home-update-navigation" aria-label="Browse updates">
   <button type="button" onClick={()=>step(-1)} disabled={current===0} aria-label="Previous update"><ChevronLeft size={20}/></button>
   <output aria-live="polite">{current+1} of {available.length}</output>
   <Link to={`/profile/${encodeURIComponent(shown.userId)}`} aria-label="View author’s profile"><UserRound size={17}/></Link>
   <button type="button" onClick={()=>step(1)} disabled={current===available.length-1} aria-label="Next update"><ChevronRight size={20}/></button>
  </nav>
 </section>}
 {composer==='choose'&&<Dialog open onOpenChange={open=>{if(!open)finishCompose();}}><DialogContent className="home-update-chooser" onCloseAutoFocus={event=>event.preventDefault()}><DialogHeader><DialogTitle>Share an update</DialogTitle><DialogDescription>Start with a Note or make a Moment.</DialogDescription></DialogHeader>
  <button type="button" onClick={()=>setComposer('note')}><MessageCircle size={20}/><span><strong>{own?.note?'Edit your Note':'Note'}</strong><small>A thought or a song for 24 hours</small></span><ChevronRight size={17}/></button>
  <button type="button" onClick={()=>{player.pausePlayback?.();setComposer('moment');}}><Disc3 size={20}/><span><strong>Moment</strong><small>Share artwork, lyrics, photos or video with a song</small></span><ChevronRight size={17}/></button>
 </DialogContent></Dialog>}
 {composer&&composer!=='choose'&&<Suspense fallback={<div className="moment-bubble-message" role="status"><Loader2 size={16}/>Opening composer…<button onClick={finishCompose}>Cancel</button></div>}>
  {composer==='note'?<PublicNotes profileId={uid} isOwn presentation="home-compose" onComposerClose={finishCompose}/>:<MomentComposer defaultLifetime="24h" artistId={user?.creator_role==='artist'?uid:undefined} onClose={finishCompose} onPublished={()=>{finishCompose();load();}}/>}
 </Suspense>}
 </section>;
}
