import {lazy,Suspense,useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Link,useLocation,useMatch,useNavigate} from 'react-router-dom';
import {Plus,ChevronRight,Loader2,RefreshCw,MessageCircle,Disc3} from 'lucide-react';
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
const HomeUpdatesScreen=lazy(()=>import('./HomeUpdatesScreen'));
const PublicNotes=lazy(()=>import('@/components/profile/PublicNotes'));
const MomentComposer=lazy(()=>import('./MomentComposer'));
const label=author=>author?.username||author?.display_name||author?.full_name||'PUBLIC listener';
export default function HomeMomentBubbles({user}){
 const uid=user?.id,nav=useNavigate(),player=usePlayer(),{blocked}=useSafety();
 const route=useMatch('/updates/:personId'),location=useLocation();
 const personId=route?.params.personId;
 const following=useHomeNotes(uid);
 const followed=following.people.filter(row=>!blocked.has(row.user_id));
 const [items,setItems]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[composer,setComposer]=useState(''),[now,setNow]=useState(Date.now);
 const [deck,setDeck]=useState([]),[selected,setSelected]=useState(''),[muted,setMuted]=useState(false);
 const lastTrigger=useRef(null),plusButton=useRef(null),screenPerson=useRef(null),wasOpen=useRef(false);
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
 const waiting=loading||following.loading;
 const viewing=Boolean(personId);
 const focusReturn=()=>globalThis.requestAnimationFrame?.(()=>{if(lastTrigger.current?.isConnected)lastTrigger.current.focus({preventScroll:true});});
 useLayoutEffect(()=>{
  if(!viewing&&wasOpen.current)focusReturn();
  wasOpen.current=viewing;
 },[viewing]);
 useEffect(()=>{
  if(!personId){screenPerson.current=null;if(selected)setSelected('');if(deck.length)setDeck([]);return;}
  if(screenPerson.current===personId)return;
  const next=homeUpdateDeck(people,personId);
  if(!next.start)return;
  // Let the Note and Moment reads finish before choosing the first update on a direct visit.
  if(waiting&&!next.entries.some(entry=>entry.userId===personId&&entry.kind==='moment'&&!entry.seen))return;
  screenPerson.current=personId;setDeck(next.entries.map(entry=>entry.key));setSelected(next.start);
 },[personId,people,waiting,deck,selected]);
 useEffect(()=>{
  if(!personId||!selected||current>=0)return;
  const removed=deck.indexOf(selected);
  const remaining=new Set(available.map(entry=>entry.key));
  setSelected(deck.slice(removed+1).find(key=>remaining.has(key))||deck.slice(0,removed).reverse().find(key=>remaining.has(key))||'');
 },[personId,selected,current,deck,available]);
 function open(person,event){
  const next=homeUpdateDeck(people,person.user_id);
  if(!next.start)return;
  lastTrigger.current=event?.currentTarget||null;screenPerson.current=person.user_id;setDeck(next.entries.map(entry=>entry.key));setSelected(next.start);
  nav('/updates/'+encodeURIComponent(person.user_id),{state:{fromUpdatesRail:true}});
 }
 function step(direction){const next=available[current+direction];if(next)setSelected(next.key);}
 function close(){if(location.state?.fromUpdatesRail)nav(-1);else nav('/',{replace:true});}
 function create(mode='choose'){
  if(!uid){nav('/login?returnTo=%2F');return;}
  if(viewing)close();
  setComposer(mode);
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
 {viewing&&<Suspense fallback={<div className="public-updates-screen public-updates-loading"><button type="button" onClick={close}>Back to Home</button><p role="status">Opening updates…</p></div>}>
  <HomeUpdatesScreen entry={shown} entries={available} current={current} loading={waiting} user={user} muted={muted} onToggleMute={()=>setMuted(value=>!value)} onClose={close} onStep={step} onSelect={setSelected} onEdit={()=>create('note')}/>
 </Suspense>}
 {composer==='choose'&&<Dialog open onOpenChange={open=>{if(!open)finishCompose();}}><DialogContent className="home-update-chooser" onCloseAutoFocus={event=>event.preventDefault()}><DialogHeader><DialogTitle>Share an update</DialogTitle><DialogDescription>Start with a Note or make a Moment.</DialogDescription></DialogHeader>
  <button type="button" onClick={()=>setComposer('note')}><MessageCircle size={20}/><span><strong>{own?.note?'Edit your Note':'Note'}</strong><small>A thought or a song for 24 hours</small></span><ChevronRight size={17}/></button>
  <button type="button" onClick={()=>{player.pausePlayback?.();setComposer('moment');}}><Disc3 size={20}/><span><strong>Moment</strong><small>Share artwork, lyrics, photos or video with a song</small></span><ChevronRight size={17}/></button>
 </DialogContent></Dialog>}
 {composer&&composer!=='choose'&&<Suspense fallback={<div className="moment-bubble-message" role="status"><Loader2 size={16}/>Opening composer…<button onClick={finishCompose}>Cancel</button></div>}>
  {composer==='note'?<PublicNotes profileId={uid} isOwn presentation="home-compose" onComposerClose={finishCompose}/>:<MomentComposer defaultLifetime="24h" artistId={user?.creator_role==='artist'?uid:undefined} onClose={finishCompose} onPublished={()=>{finishCompose();load();}}/>}
 </Suspense>}
 </section>;
}
