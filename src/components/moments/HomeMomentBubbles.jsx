import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {Plus,Clock3,ChevronRight,Loader2,RefreshCw} from 'lucide-react';
import Avatar from '@/components/Avatar';
import ScrollShelf from '@/components/ScrollShelf';
import {usePlayer} from '@/context/PlayerContext';
import {useSafety} from '@/context/SafetyContext';
import {momentsApi,momentError} from '@/lib/momentsApi';
import {recentMomentPeople,nextMomentDeadline} from '@/lib/momentStories';
import {homeMomentDeck} from '@/lib/momentFormats';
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
 const [items,setItems]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[composer,setComposer]=useState(false),[now,setNow]=useState(Date.now);
 const [deck,setDeck]=useState([]),[selected,setSelected]=useState(''),[muted,setMuted]=useState(false);
 const lastTrigger=useRef(null);
 const version=useRef(0),alive=useRef(true);
 const load=useCallback(async()=>{const request=++version.current;try{const result=await withReadTimeout(momentsApi('bubbles'),12000);if(alive.current&&request===version.current){setItems(result.items);setError('');setNow(Date.now());}}catch(e){if(alive.current&&request===version.current)setError(momentError(e));}finally{if(alive.current&&request===version.current)setLoading(false);}},[uid,blocked]);
 useEffect(()=>{alive.current=true;load();const refresh=()=>{if(!document.hidden)load();};const follow=event=>{if(event.detail?.uid&&event.detail.uid!==uid)return;if(event.detail?.following===false)setItems(old=>old.filter(row=>row.user_id!==event.detail.followingId));refresh();};const timer=setInterval(refresh,60000);window.addEventListener('moments:changed',refresh);window.addEventListener('follows:changed',follow);window.addEventListener('online',refresh);document.addEventListener('visibilitychange',refresh);return()=>{alive.current=false;version.current++;clearInterval(timer);window.removeEventListener('moments:changed',refresh);window.removeEventListener('follows:changed',follow);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',refresh);};},[uid,load]);
 useEffect(()=>{const seen=e=>{if(e.detail?.viewer_id!==uid)return;setItems(old=>old.map(person=>({...person,posts:person.posts.map(post=>post.id===e.detail.post_id?{...post,seen:true}:post)})));};window.addEventListener('moments:seen',seen);return()=>window.removeEventListener('moments:seen',seen);},[uid]);
 useEffect(()=>{const next=nextMomentDeadline(items.flatMap(person=>person.posts),now);if(!Number.isFinite(next))return;const timer=setTimeout(()=>setNow(Date.now()),Math.max(1,Math.min(60000,next-Date.now()+10)));return()=>clearTimeout(timer);},[items,now]);
 const people=recentMomentPeople(items.filter(item=>!blocked.has(item.user_id)&&(item.user_id===uid||item.is_following===true)),uid,now),own=people.find(item=>item.user_id===uid),others=people.filter(item=>item.user_id!==uid);
 const noteByUser=new Map(followed.filter(row=>row.note).map(row=>[row.user_id,row.note]));
 const momentUsers=new Set(others.map(person=>person.user_id));
 const shelfPeople=[...others,...followed.filter(row=>row.user_id!==uid&&!momentUsers.has(row.user_id)).map(row=>({...row,posts:[]}))];
 const visibleIds=new Set(people.flatMap(person=>person.posts.map(post=>post.id))),available=deck.filter(post=>visibleIds.has(post.id));
 const current=available.findIndex(post=>post.id===selected);
 function open(person,event){
  const next=homeMomentDeck(people,person.user_id);
  const first=person.posts.find(post=>!post.seen)||person.posts[0];
  if(!first)return;
  lastTrigger.current=event?.currentTarget||null;setDeck(next);setSelected(first.id);
 }
 function step(direction){const next=available[current+direction];if(next)setSelected(next.id);}
 function close(){setSelected('');globalThis.requestAnimationFrame?.(()=>lastTrigger.current?.focus({preventScroll:true}));}
 function create(){if(!uid){nav('/login?returnTo='+encodeURIComponent('/moments?create=1&lifetime=24h'));return;}player.pausePlayback?.();setSelected('');setComposer(true);}
 return <section className="home-moment-bubbles" aria-labelledby="home-moments-title"><header><h2 id="home-moments-title"><Link to="/moments">Latest Moments<ChevronRight size={17}/></Link></h2></header>
 <ScrollShelf className={"moment-bubble-rail"+(noteByUser.size?" has-profile-notes":"")} label="People you follow, Moments and Notes" dragScroll>
  <div className="moment-bubble-item moment-bubble-own">
   {noteByUser.has(uid)&&<div className="moment-profile-note"><Suspense fallback={null}><PublicNotes profileId={uid} isOwn homeNote={noteByUser.get(uid)} onView={()=>setSelected('')}/></Suspense></div>}
   <div className="moment-bubble-own-art"><button type="button" className="moment-bubble" aria-pressed={own ? current>=0&&available[current]?.user_id===uid : undefined} data-unseen={!!own?.has_unseen} aria-label={own?'View your recent Moments':'Post your first Moment'} onClick={event=>own?open(own,event):create()}><span className="moment-bubble-ring"><Avatar user={user||{display_name:'You'}} size={62} showBadge={false} active={false}/></span></button><button type="button" className="moment-bubble-add" onClick={create} aria-label="Post a new Moment"><Plus size={15}/></button></div>
   <span>Your Moment</span>
  </div>
  {loading&&!shelfPeople.length?Array.from({length:5},(_,index)=><div key={index} className="moment-bubble-skeleton" aria-hidden="true"/>):shelfPeople.map((person,index)=>{
   const note=noteByUser.get(person.user_id);
   const hasMoment=person.posts.length>0;
   const art=<span className="moment-bubble-ring"><Avatar user={person.author} size={62} showBadge={false} active={false} loading="lazy"/>{person.has_temporary&&<span className="moment-bubble-clock"><Clock3 size={11}/></span>}</span>;
   return <div key={person.user_id} className="moment-bubble-item" data-unseen={person.has_unseen||undefined} style={{'--bubble-delay':Math.min(index,5)*25+'ms'}}>
    {note&&<div className="moment-profile-note"><Suspense fallback={null}><PublicNotes profileId={person.user_id} isOwn={false} homeNote={note} onView={()=>setSelected('')}/></Suspense></div>}
    {hasMoment?<button type="button" className="moment-bubble" aria-pressed={current>=0&&available[current]?.user_id===person.user_id} data-unseen={person.has_unseen} aria-label={`${label(person.author)}${person.has_unseen?', new Moments':', viewed Moments'}${person.has_temporary?', includes a 24-hour Moment':''}`} onClick={event=>open(person,event)}>{art}</button>
      :<Link className="moment-bubble" to={`/profile/${encodeURIComponent(person.user_id)}`} aria-label={`View ${label(person.author)}’s profile`}>{art}</Link>}
    <span>{label(person.author)}</span>
   </div>;
  })}
 </ScrollShelf>
 {loading&&<span className="sr-only" role="status">Loading recent Moments</span>}{error&&<p className="moment-bubble-message" role="status">Couldn’t refresh Moments.<button type="button" onClick={load}><RefreshCw size={13}/>Retry</button></p>}
 {current>=0&&<Suspense fallback={<p className="home-stage-feedback" role="status">Opening Moment…</p>}><HomeMomentStage key={selected} id={selected} user={user} onClose={close} onStep={step} hasPrevious={current>0} hasNext={current<available.length-1} muted={muted} onToggleMute={()=>setMuted(value=>!value)}/></Suspense>}
 {composer&&<Suspense fallback={<div className="moment-bubble-message" role="status"><Loader2 size={16}/>Opening composer…<button onClick={()=>setComposer(false)}>Cancel</button></div>}><MomentComposer defaultLifetime="24h" artistId={user?.creator_role==='artist'?uid:undefined} onClose={()=>setComposer(false)} onPublished={()=>{setComposer(false);load();}}/></Suspense>}
 </section>;
}