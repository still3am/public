import NoteStickers from "@/components/profile/NoteStickers";
import AutoRecover from "@/components/AutoRecover";
import {lazy,Suspense,useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import {ChevronRight,Loader2,MessageCircle} from 'lucide-react';
import Avatar from '@/components/Avatar';
import ScrollShelf from '@/components/ScrollShelf';
import {usePlayer} from '@/context/PlayerContext';
import {useSafety} from '@/context/SafetyContext';
import {momentsApi,momentError,MOMENTS_PAUSED_NOTICE,readHomePublicMomentDates} from '@/lib/momentsApi';
import {base44} from '@/api/base44Client';
import {readAllPages} from '@/lib/readPages';
import {recentMomentPeople,nextMomentDeadline} from '@/lib/momentStories';
import {homeUpdatesPath} from '@/lib/homeUpdates';
import {orderHomeUpdatePeople,homeMomentAge,homeViewerSnapshot} from '@/lib/homeUpdateShelf';
import {getMomentDraft} from '@/lib/momentDrafts';
import {startReactionPress} from '@/lib/reactionPress';
import ShareUpdateChooser from './ShareUpdateChooser';
import {withReadTimeout} from '@/lib/readTimeout';
import {useHomeNotes} from '@/hooks/useHomeNotes';
import './home-moment-bubbles.css';
const PublicNotes=lazy(()=>import('@/components/profile/PublicNotes'));
const MomentComposer=lazy(()=>import('./MomentComposer'));
const label=author=>author?.username||author?.display_name||author?.full_name||'PUBLIC listener';
export default function HomeMomentBubbles({user}){
 const uid=user?.id,nav=useNavigate(),player=usePlayer(),{blocked}=useSafety();
 const {pathname}=useLocation();
 const following=useHomeNotes(uid,{active:pathname==='/'});
 const [followedProfileSnapshot,setFollowedProfiles]=useState(null);
 const followedProfiles=homeViewerSnapshot(followedProfileSnapshot,uid)?.rows||[];
 useEffect(()=>{
  if(!uid||pathname!=='/')return;
  let active=true,request=0;
  const refresh=async()=>{
   const stamp=++request;
   try{
    const follows=await readAllPages(opts=>base44.entities.Follow.filter({follower_id:uid},{sort:'-created_date',...opts}));
    const ids=[...new Set(follows.map(row=>row.following_id).filter(Boolean))];
    const profiles=ids.length?await readAllPages(opts=>base44.entities.PublicProfile.filter({user_id:{$in:ids},visible:true},{sort:'-created_date',...opts})):[];
    if(active&&request===stamp)setFollowedProfiles({viewer:uid,rows:profiles.map(profile=>({user_id:profile.user_id,author:profile}))});
   }catch(error){if(active&&request===stamp&&[401,403].includes(Number(error?.response?.status??error?.status)))setFollowedProfiles(null);/* keep same-viewer rows on transient failure */}
  };
  const changed=event=>{if(event.detail?.uid&&event.detail.uid!==uid)return;if(event.detail?.following===false)setFollowedProfiles(old=>old?.viewer===uid?{...old,rows:old.rows.filter(row=>row.user_id!==event.detail.followingId)}:old);refresh();};
  refresh();window.addEventListener('follows:changed',changed);
  return()=>{active=false;request++;window.removeEventListener('follows:changed',changed);};
 },[uid,pathname]);
 const followed=useMemo(()=>{
  const notes=new Map(following.people.map(row=>[row.user_id,row.note||null]));
  const self=following.people.find(row=>row.user_id===uid);
  const base=followedProfiles.length?[...(self?[self]:[]),...followedProfiles.filter(row=>row.user_id!==uid)]:following.people;
  return base.map(row=>({...row,note:notes.get(row.user_id)??row.note??null})).filter(row=>!blocked.has(row.user_id));
 },[followedProfiles,following.people,blocked,uid]);
 // Historical display is account- and follow-set-scoped. Refresh once per
 // changed follow list or actual post, not once per listener or animation frame.
 const historyKey=[...new Set(followed.filter(row=>row.user_id!==uid&&!blocked.has(row.user_id)).map(row=>row.user_id))].sort().slice(0,100).join('|');
 const [history,setHistory]=useState(null);
 useEffect(()=>{
  if(!uid||pathname!=='/'||!historyKey)return;
  let active=true,version=0;
  const refresh=async()=>{const stamp=++version;setHistory(null);try{
   const dates=await withReadTimeout(readHomePublicMomentDates(uid,historyKey.split('|')),12000);
   if(active&&stamp===version)setHistory({viewer:uid,key:historyKey,dates});
  }catch{if(active&&stamp===version)setHistory(null);}};
  refresh();window.addEventListener('moments:changed',refresh);window.addEventListener('blocks:changed',refresh);
  return()=>{active=false;version++;window.removeEventListener('moments:changed',refresh);window.removeEventListener('blocks:changed',refresh);};
 },[uid,pathname,historyKey]);
 const [snapshot,setSnapshot]=useState(null),[composer,setComposer]=useState(''),[now,setNow]=useState(Date.now);
 const shelf=homeViewerSnapshot(snapshot,uid);
 const items=shelf?.items||[],error=shelf?.error||'',loading=!!uid&&(!shelf||shelf.loading);
 const updateItems=useCallback(map=>setSnapshot(old=>old?.viewer===uid?{...old,items:map(old.items)}:old),[uid]);
 const lastTrigger=useRef(null),ownButton=useRef(null),hold=useRef(null),held=useRef(false);
 useEffect(()=>()=>hold.current?.cancel(),[uid,pathname]);
 const version=useRef(0),alive=useRef(true);
 const load=useCallback(async()=>{
  if(!uid)return;
  const request=++version.current;setSnapshot(old=>({viewer:uid,items:old?.viewer===uid?old.items:[],loading:true,error:''}));
  try{
   const result=await withReadTimeout(momentsApi('bubbles'),10000);
   if(alive.current&&request===version.current){setSnapshot({viewer:uid,items:result.items,loading:false,partial:!!result.nativePartial||!!result.stale,error:result.stale?MOMENTS_PAUSED_NOTICE:''});setNow(Date.now());}
  }catch(e){
   if(alive.current&&request===version.current)setSnapshot(old=>({viewer:uid,items:old?.viewer===uid?old.items:[],loading:false,error:momentError(e)}));
  }
 },[uid]);
 useEffect(()=>{if(pathname!=='/'||!uid)return;alive.current=true;load();const refresh=()=>{if(!document.hidden){setNow(Date.now());if(navigator.onLine!==false)load();}};const follow=event=>{if(event.detail?.uid&&event.detail.uid!==uid)return;if(event.detail?.following===false)updateItems(old=>old.filter(row=>row.user_id!==event.detail.followingId));refresh();};const timer=setInterval(refresh,60000);window.addEventListener('moments:changed',refresh);window.addEventListener('follows:changed',follow);window.addEventListener('online',refresh);document.addEventListener('visibilitychange',refresh);return()=>{alive.current=false;version.current++;clearInterval(timer);window.removeEventListener('moments:changed',refresh);window.removeEventListener('follows:changed',follow);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',refresh);};},[uid,load,pathname,updateItems]);
 useEffect(()=>{const seen=e=>{if(e.detail?.viewer_id!==uid)return;updateItems(old=>old.map(person=>({...person,posts:person.posts.map(post=>post.id===e.detail.post_id?{...post,seen:true}:post)})));};window.addEventListener('moments:seen',seen);return()=>window.removeEventListener('moments:seen',seen);},[uid,updateItems]);
 useEffect(()=>{const next=nextMomentDeadline(items.flatMap(person=>person.posts),now);if(!Number.isFinite(next))return;const timer=setTimeout(()=>setNow(Date.now()),Math.max(1,Math.min(60000,next-Date.now()+10)));return()=>clearTimeout(timer);},[items,now]);
 const moments=recentMomentPeople(items.filter(item=>!blocked.has(item.user_id)&&(item.user_id===uid||item.is_following===true)),uid,now);
 const followedById=new Map(followed.map(row=>[row.user_id,row]));
 const people=moments.map(row=>({...row,note:followedById.get(row.user_id)?.note}));
 const known=new Set(people.map(row=>row.user_id));
 people.push(...followed.filter(row=>!known.has(row.user_id)).map(row=>({...row,author:row.user_id===uid?user:row.author,posts:[]})));
 const ordered=orderHomeUpdatePeople(people,uid,now);
 const own=ordered.find(row=>row.user_id===uid),shelfPeople=ordered.filter(row=>row.user_id!==uid);
 const publicDates=homeViewerSnapshot(history,uid,historyKey)?.dates||null;
 const ageReliable=!loading&&!error;
 const canBlurAge=ageReliable&&!shelf?.partial&&!following.loading&&!following.failed&&!following.limited;
 const waiting=loading||!!uid&&following.loading;
 useLayoutEffect(()=>{
  if(pathname==='/'&&lastTrigger.current){
   const target=lastTrigger.current;lastTrigger.current=null;
   globalThis.requestAnimationFrame?.(()=>{if(target.isConnected)target.focus({preventScroll:true});});
  }
 },[pathname]);
 function open(person,event){
  const path=homeUpdatesPath(person,uid);
  if(!path)return;
  lastTrigger.current=event?.currentTarget||null;nav(path);
 }
 function create(mode='choose'){
  if(!uid){nav('/login?returnTo=%2F');return;}
  setComposer(mode);
 }
 function finishCompose(){setComposer('');globalThis.requestAnimationFrame?.(()=>ownButton.current?.focus({preventScroll:true}));}
 function cancelHold(){hold.current?.cancel();hold.current=null;}
 function openOptions(suppressTap=false){cancelHold();held.current=suppressTap;create();}
 function ownTap(event,person,hasUpdate){
  if(event.detail!==0&&held.current){held.current=false;return;}
  if(hasUpdate)open(person,event);
  else if(uid)nav('/profile/'+encodeURIComponent(uid));
  else create();
 }
 function avatar(person,owner=false){
  const hasMoment=!!person?.posts.length, note=person?.note, hasUpdate=hasMoment||!!note;
  const name=owner?'Your updates':label(person.author);
  const days=owner?null:homeMomentAge(person,publicDates,now,ageReliable);
  const ageTitle=days===null?undefined:'Last visible permanent Moment: '+days+' days ago';
  const blurred=days!==null&&canBlurAge;
  const status=hasMoment&&note?'Note + Moment':hasMoment?'Moment':note?'Note':'';
  const summary=note?.caption?.trim()||note?.track?.title||status;
  const current=followedById.get(owner?uid:person.user_id)?.author;
  const base=owner?user:person.author;
  const media=owner&&(user?.avatar_url||user?.avatar_preset)?user:
    current?.avatar_url||current?.avatar_preset?current:base;
  const fallback=media===base?current:base;
  const samePhoto=media?.avatar_url&&media.avatar_url===fallback?.avatar_url?fallback:null;
  const bubbleAuthor={...base,...current,...(owner?user:{}),avatar_url:media?.avatar_url,
   avatar_preset:media?.avatar_preset,avatar_video_url:media?.avatar_video_url??samePhoto?.avatar_video_url,avatar_gif_url:media?.avatar_gif_url??samePhoto?.avatar_gif_url};
  const art=<><span className="moment-bubble-ring"><Avatar user={bubbleAuthor} size="100%" motion={!blurred} active={!composer&&!blurred} className={blurred?"home-update-dormant-photo":""} loading={owner?undefined:'lazy'}/>{days!==null&&<span className="home-update-age" aria-hidden="true" title={ageTitle}>{days>99?'99+':days}d</span>}{note&&<span className="home-update-note-badge" data-emoji={note.emoji?true:undefined} aria-hidden="true">{note.emoji||<MessageCircle size={11}/>}</span>}{note?.id&&uid&&pathname==="/"&&<NoteStickers key={JSON.stringify([uid,person.user_id,note.id,note.expires_at])} owner={person.user_id} viewer={uid} note={note}/>}</span><span className="home-update-label">{name}</span>{hasUpdate&&<span className="home-update-caption" aria-hidden="true">{summary}</span>}{days!==null&&<span className="home-update-caption" aria-hidden="true">Last kept post</span>}</>;
  const updateLabel=hasUpdate?name+', '+status+(person.has_unseen?', new Moment':''):undefined;
  if(owner)return <button ref={ownButton} type="button" className="moment-bubble home-update-avatar home-update-owner" data-unseen={person?.has_unseen||undefined}
   aria-label={updateLabel||(uid?'Your updates, view your profile':'Your updates, sign in to share')} aria-haspopup="dialog" aria-expanded={composer==='choose'} aria-keyshortcuts="Shift+F10" aria-describedby="home-updates-share-help"
   onPointerDown={event=>{if(!event.isPrimary||event.button!==0)return;cancelHold();held.current=false;hold.current=startReactionPress(event,()=>openOptions(true));}}
   onPointerMove={event=>hold.current?.move(event)} onPointerUp={cancelHold} onPointerCancel={cancelHold} onPointerLeave={cancelHold} onBlur={cancelHold}
   onContextMenu={event=>{event.preventDefault();if(!held.current||event.button===2)openOptions(true);}}
   onKeyDown={event=>{if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')){event.preventDefault();openOptions();}}}
   onClick={event=>ownTap(event,person,hasUpdate)}>{art}</button>;
  if(hasUpdate)return <button type="button" className="moment-bubble home-update-avatar" data-unseen={person.has_unseen||undefined} aria-label={updateLabel} onClick={event=>open(person,event)}>{art}</button>;
  return <Link className="moment-bubble home-update-avatar" to={`/profile/${encodeURIComponent(person.user_id)}`} aria-label={`View ${name}’s profile${ageTitle?", "+ageTitle:""}`} title={ageTitle}>{art}</Link>;
 }
 return <section className="home-moment-bubbles home-updates" aria-labelledby="home-moments-title">
 <header><h2 id="home-moments-title">Latest updates</h2><Link to={uid?"/moments?view=following":"/moments"}>Moments<ChevronRight size={14}/></Link></header>
 <ScrollShelf className="moment-bubble-rail" label="Notes and Moments from people you follow" dragScroll>
  <div className="moment-bubble-item moment-bubble-own">{avatar(own,true)}</div>
  {waiting&&!shelfPeople.length?Array.from({length:5},(_,index)=><div key={index} className="moment-bubble-skeleton" aria-hidden="true"/>):shelfPeople.map((person,index)=><div key={person.user_id} className="moment-bubble-item" style={{'--bubble-delay':Math.min(index,5)*25+'ms'}}>{avatar(person)}</div>)}
 </ScrollShelf>
 <span id="home-updates-share-help" className="sr-only">Press and hold, right-click, or press Shift+F10 for Note and Moment posting options.</span>
 {waiting&&<span className="sr-only" role="status">Loading updates</span>}{error&&<p className="moment-bubble-message" role="status">{error}{error!==MOMENTS_PAUSED_NOTICE&&<AutoRecover scope="HomeMomentBubbles.jsx10258" run={load}/>}</p>}
 {composer==='choose'&&<ShareUpdateChooser hasNote={!!own?.note} hasDraft={!!getMomentDraft(uid)} onClose={finishCompose} onChoose={mode=>{if(mode==='moment'||mode==='draft')player.pausePlayback?.();setComposer(mode);}}/>}
 {composer&&composer!=='choose'&&<Suspense fallback={<div className="moment-bubble-message" role="status"><Loader2 size={16}/>Opening composer…<button onClick={finishCompose}>Cancel</button></div>}>
  {composer==='note'?<PublicNotes profileId={uid} isOwn presentation="home-compose" onComposerClose={finishCompose}/>:<MomentComposer key={uid} draftOwner={uid} resume={composer==='draft'} defaultLifetime="24h" artistId={user?.creator_role==='artist'?uid:undefined} onClose={finishCompose} onPublished={()=>{finishCompose();load();}}/>}
 </Suspense>}
 </section>;
}