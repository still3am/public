import AutoRecover from '@/components/AutoRecover';
import {readCommentDraft,updateCommentDraft,saveCommentDraft,clearCommentDraft} from '@/lib/momentCommentDraft';
import {momentAvailable,nextMomentDeadline} from '@/lib/momentStories';
import MomentGifPicker, { MomentGif } from '@/components/moments/MomentGifPicker';
import { MomentThread } from '@/components/moments/MomentReplies';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Music2, Trash2, X, Flag, ShieldOff, Loader2, ArrowLeft, ChevronUp, Send, Clapperboard, ExternalLink, Heart } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { useSafety } from '@/context/SafetyContext';
import { usePlayer } from '@/context/PlayerContext';
import { useCoverUrl } from '@/hooks/useCoverUrl';
import { useHomeNotes } from '@/hooks/useHomeNotes';
import { mergeUpdateReels, moveInUpdateFeed, selectedMomentFirst, reconcileReelIndex, noteMomentPath, readHomeNoteAnchor, matchesMomentNoteAnchor, legacyHomeMomentOwner } from '@/lib/homeUpdates';
import { readAllPages } from '@/lib/readPages';
import { requestFollowState as setFollowState, followError } from '@/lib/followActions';
import { usePendingFollows } from '@/hooks/usePendingFollows';
import { shareLink } from '@/lib/shareLink';
import {withReadTimeout} from '@/lib/readTimeout';
import {ReelByline,ReelCaption} from '@/components/moments/ReelEntryChrome';
import {isMomentDiscoverSwipe} from '@/lib/momentFeedGesture';
import Avatar from '@/components/Avatar';
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import {ReelDiscussion,ReelMenu,ReelShare} from '@/components/moments/ReelActions';
import NoteReactions from '@/components/profile/NoteReactions';
import ReelSongOptions from '@/components/moments/ReelSongOptions';
import ReelOverlay from '@/components/moments/ReelOverlay';
import MomentMedia from '@/components/moments/MomentMedia';
import ShareUpdateChooser from "@/components/moments/ShareUpdateChooser";
import MomentComposer from '@/components/moments/MomentComposer';
import { momentsApi, momentError, momentsCreditError, MOMENTS_PAUSED_NOTICE } from '@/lib/momentsApi';
import {getMomentDraft} from '@/lib/momentDrafts';
import {createMomentDoubleTap} from '@/lib/momentDoubleTap';
import '@/components/moments/moments.css';
import '@/components/moments/mobile-feed.css';
const PublicNotes=lazy(()=>import('@/components/profile/PublicNotes'));
const readMoments=(action,data)=>withReadTimeout(momentsApi(action,data),action==='get'?10000:18000,'Moments took too long to load. Try again.');
const name = (p) => p?.display_name || p?.username || 'PUBLIC listener';
function SongArtwork({ url }) {
  const fixed = useCoverUrl(url);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [fixed]);
  return fixed && !failed
    ? <img src={fixed} alt="" loading="lazy" onError={() => setFailed(true)} />
    : <Music2 size={21} aria-hidden="true" />;
}
export function MomentComments({ post, onReport, mobile = true }) {
  const { user } = useAuth(),nav = useNavigate();const [rows, setRows] = useState([]),[body, setBody] = useState(''),[busy, setBusy] = useState(false),[loading, setLoading] = useState(true),[error, setError] = useState(''),[page, setPage] = useState({ offset: 0, more: false });const section = useRef(null),live = useRef(true),lock = useRef(false),token = useRef(crypto.randomUUID());
  const [reply,setReply]=useState(null),[gif,setGif]=useState(''),[showGifs,setShowGifs]=useState(false),[updatedThread,setUpdatedThread]=useState(null),[activeCommentId,setActiveCommentId]=useState(null);
  const composerInput=useRef(null),draftRef=useRef(null);
  function applyDraft(changes){
    const previous=draftRef.current||{body,gif,reply,requestId:token.current};
    const next=updateCommentDraft(previous,changes);draftRef.current=next;token.current=next.requestId;
    setBody(next.body);setGif(next.gif);setReply(next.reply);if(user?.id)saveCommentDraft(user.id,post,next);
  }
  function resetDraft(){
    if(user?.id)clearCommentDraft(user.id,post);
    const next=readCommentDraft(user?.id,post);draftRef.current=next;token.current=next.requestId;
    setBody(next.body);setGif(next.gif);setReply(next.reply);setShowGifs(false);setShowEmojis(false);
  }
  function chooseReply(comment, parent=comment.id){
    applyDraft({reply:{parent,label:name(comment.author)}});
    composerInput.current?.focus({preventScroll:true});
  }
  const [showEmojis, setShowEmojis] = useState(false);
  const addEmoji = (emoji) => {const value=draftRef.current?.body??body;if(value.length+emoji.length<=1000)applyDraft({body:value+emoji});};
  const commentVersion = useRef(0),scopeVersion=useRef(0);
  const [retryPage,setRetryPage]=useState(null);
  const load = async (more = false) => {const version = ++commentVersion.current;setLoading(true);setError('');setRetryPage(null);try {const result = await withReadTimeout(momentsApi('comments', { id: post.id,...post.discussion, offset: more ? page.offset : 0 }),15000,'Comments took too long to load.');if (!live.current || version !== commentVersion.current) return;setRows((old) => more ? [...old, ...result.items.filter((x) => !old.some((y) => y.id === x.id))] : result.items);setPage({ offset: result.next_offset, more: result.has_more });} catch (e) {if (live.current && version === commentVersion.current) {setError(momentError(e));const status=Number(e?.response?.status??e?.status);if(!momentsCreditError(e)&&(!status||status===408||status===429||status>=500))setRetryPage(more?'more':'first');}} finally {if (live.current && version === commentVersion.current) setLoading(false);}};
  useEffect(() => {live.current = true;scopeVersion.current++;lock.current=false;setRows([]);setPage({offset:0,more:false});const restored=readCommentDraft(user?.id,post);draftRef.current=restored;token.current=restored.requestId;setBody(restored.body);setReply(restored.reply);setGif(restored.gif);setShowGifs(false);setShowEmojis(false);setUpdatedThread(null);setActiveCommentId(null);setBusy(false);setError('');setRetryPage(null);if (user) load();else setLoading(false);return () => {live.current = false;commentVersion.current++;scopeVersion.current++;};}, [post.id,post.discussion?.note_key,user?.id]);
  useEffect(() => {
    const sheet = section.current?.closest('.moment-comments-sheet');
    const viewport = window.visualViewport;
    if (!sheet || !viewport) return;
    function fitViewport() {
      sheet.style.setProperty('--discussion-height', viewport.height + 'px');
      sheet.style.setProperty('--discussion-lift', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px');
      sheet.toggleAttribute('data-keyboard', window.innerHeight - viewport.height > 120);
    }
    fitViewport();
    viewport.addEventListener('resize', fitViewport);
    viewport.addEventListener('scroll', fitViewport);
    return () => {
      viewport.removeEventListener('resize', fitViewport);
      viewport.removeEventListener('scroll', fitViewport);
    };
  }, []);
  async function submit(e) {e.preventDefault();if (!user) {nav('/login?returnTo=' + encodeURIComponent('/moments/' + post.id));return;}if (lock.current || (!body.trim() && !gif)) return;const scope=scopeVersion.current;const valid=()=>live.current&&scope===scopeVersion.current;lock.current = true;setBusy(true);setError('');setRetryPage(null);const requestId=token.current;try {await momentsApi('comment', { id: post.id,...post.discussion, body, ...(gif?{gif_id:gif}:{}), ...(reply?{parent_id:reply.parent}:{}), request_id:requestId });clearCommentDraft(user.id,post,requestId);if (valid()) {resetDraft();if(reply)setUpdatedThread({id:reply.parent});else await load();}} catch (e) {if (valid()) setError(momentError(e));} finally {if(valid()){lock.current = false;setBusy(false);}}}
  async function remove(c) {if (lock.current) return;const scope=scopeVersion.current;const valid=()=>live.current&&scope===scopeVersion.current;lock.current = true;setBusy(true);setRetryPage(null);try {await momentsApi('delete_comment', { id: post.id,...post.discussion, comment_id: c.id });if(valid()){setRows((old) => old.filter((x) => x.id !== c.id));setActiveCommentId(null);}} catch (e) {if(valid())setError(momentError(e));} finally {if(valid()){lock.current = false;setBusy(false);}}}
  return <section ref={section} className="discussion-comments" aria-label={post.discussion?"Note comments":"Moment comments"} onClick={(event)=>{if(event.target instanceof Element && !event.target.closest('.discussion-comment'))setActiveCommentId(null);}}>
    <div className="discussion-list" aria-busy={loading}>
      {!user && <p className="discussion-empty"><Link to={'/login?returnTo=' + encodeURIComponent('/moments/' + post.id)}>Sign in to join the conversation.</Link></p>}
      {user && !rows.length && !loading && !error && <p className="discussion-empty">Be the first to comment.</p>}
      {rows.map((comment) => {
        const author = comment.author;
        const profile = author?.user_id ? '/profile/' + author.user_id : null;
        const date = new Date(comment.created_date);
        return <article className="discussion-comment" key={comment.id} data-active={activeCommentId===comment.id?'true':undefined} tabIndex={comment.can_delete?0:undefined} onFocus={()=>setActiveCommentId(comment.id)} onClick={()=>setActiveCommentId(comment.id)}>
          {profile ? <Link to={profile} aria-label={name(author)}><Avatar user={author} size={34} /></Link> : <Avatar user={author ?? {}} size={34} />}
          <div>
            <div className="discussion-byline">
              {profile ? <Link to={profile}><strong>{name(author)}</strong></Link> : <strong>{name(author)}</strong>}
              {!Number.isNaN(date.getTime()) && <time dateTime={date.toISOString()}>{date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</time>}
            </div>
            {comment.body&&<p>{comment.body}</p>}
            <MomentGif id={comment.gif_id}/>
            <button type="button" className="moment-thread-action" disabled={busy} onClick={()=>chooseReply(comment)}>Reply</button>
            <MomentThread moment={post.id} discussion={post.discussion} parent={comment.id} hasReplies={comment.has_replies} updated={updatedThread?.id===comment.id?updatedThread:null} onReply={child=>chooseReply(child,comment.id)} onReport={onReport}/>
          </div>
          {comment.can_delete ?
          activeCommentId===comment.id && <button type="button" className="comment-delete-action" disabled={busy} aria-label="Delete comment" onClick={(event) => {event.stopPropagation();remove(comment);}}><X size={18} /></button> :
          <button type="button" aria-label="Report comment" onClick={() => onReport({ type: 'moment_comment', id: comment.id, userId: author?.user_id })}><Flag size={15} /></button>}
        </article>;
      })}
      {loading && <p className="discussion-empty" role="status">Loading comments…</p>}
      {page.more && !loading && retryPage===null && <button disabled={busy} className="discussion-more" type="button" onClick={() => load(true)}>Load more comments</button>}
    </div>
    {error && <p className="discussion-error" role="alert">{error}</p>}
    {retryPage!==null && !loading && <p className="discussion-empty" role="status">Comments will refresh automatically.<AutoRecover scope={'moment-comments:'+post.id+':'+retryPage} run={()=>load(retryPage==='more')} disabled={busy||loading}/></p>}
    {user && <div className="discussion-composer">
      <div className="discussion-reactions" role="group" aria-label="Quick reactions">
        {[['❤️', 'Heart'], ['🙌', 'Celebrate'], ['🔥', 'Fire'], ['👏', 'Clap'], ['😢', 'Sad'], ['😍', 'Love'], ['😮', 'Surprised'], ['😂', 'Laugh']].map(([emoji, label]) =>
        <button type="button" key={label} aria-label={'Add ' + label + ' reaction'} disabled={busy || body.length + emoji.length > 1000} onClick={() => addEmoji(emoji)}>{emoji}</button>)}
        <button type="button" className="discussion-emoji-more" aria-label={showEmojis ? 'Hide more emojis' : 'Show more emojis'} aria-expanded={showEmojis} aria-controls={'discussion-emoji-picker-' + post.id} onClick={() => setShowEmojis((value) => !value)}><Plus size={19} /></button>
      </div>
      <div id={'discussion-emoji-picker-' + post.id} className="discussion-emoji-picker" role="group" aria-label="More emojis" hidden={!showEmojis}>
        {[['🎶', 'Music'], ['🎧', 'Headphones'], ['🎤', 'Microphone'], ['💿', 'Record'], ['✨', 'Sparkles'], ['💯', 'Hundred'], ['🫶', 'Heart hands'], ['💜', 'Purple heart'], ['🤍', 'White heart'], ['😎', 'Cool'], ['🥹', 'Holding back tears'], ['😭', 'Crying'], ['🤩', 'Starstruck'], ['😂', 'Laughing'], ['👀', 'Eyes'], ['🤔', 'Thinking'], ['🙃', 'Upside down'], ['🤯', 'Mind blown'], ['👍', 'Thumbs up'], ['🙏', 'Thanks'], ['💃', 'Dancing'], ['🕺', 'Dancer'], ['⚡', 'Lightning'], ['🎉', 'Party']].map(([emoji, label]) =>
        <button type="button" key={label} aria-label={'Add ' + label} disabled={busy || body.length + emoji.length > 1000} onClick={() => addEmoji(emoji)}>{emoji}</button>)}
      </div>
      {reply&&<div className="moment-reply-context"><span>Replying to {reply.label}</span><button type="button" disabled={busy} onClick={()=>applyDraft({reply:null})}>Cancel reply</button></div>}
      {gif&&<div className="moment-reply-context"><MomentGif id={gif}/><button type="button" disabled={busy} onClick={()=>applyDraft({gif:''})}>Remove GIF</button></div>}
      {showGifs&&<MomentGifPicker id={"moment-gif-picker-"+post.id} inline={!mobile} onClose={()=>setShowGifs(false)} onSelect={id=>{if(id){applyDraft({gif:id});setShowGifs(false);}}}/>}
      {(body.trim()||gif)&&<div className="flex items-center justify-between gap-2 px-3 py-1 text-xs text-white/60"><span>Draft saved in this tab</span><button type="button" disabled={busy} onClick={resetDraft} className="text-white/80 font-semibold hover:text-white">Discard</button></div>}
      <form onSubmit={submit}>
        <Avatar user={user} size={40} />
        <input ref={composerInput} aria-label={reply?"Write a reply":"Write a comment"} placeholder={reply?"Write a reply…":"Add a comment…"} maxLength={1000} value={body} disabled={busy} onChange={(event) => applyDraft({body:event.target.value})} />
        <button type="button" className="discussion-gif-button" aria-label={gif?"Change GIF":"Add a GIF"} aria-expanded={showGifs} aria-controls={"moment-gif-picker-"+post.id} disabled={busy} onClick={()=>setShowGifs(value=>!value)}><Clapperboard size={20} aria-hidden="true"/><span>GIF</span></button>
        <button type="submit" disabled={busy || (!body.trim() && !gif)} aria-label="Post comment">{busy ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}</button>
      </form>
    </div>}
  </section>;
}
export function ReportMoment({ target, onClose }) {
  const [reason, setReason] = useState(''),[busy, setBusy] = useState(false),[sent, setSent] = useState(false),[error, setError] = useState('');
  async function send() {if (busy || reason.trim().length < 3) return;setBusy(true);try {const result=await base44.functions.invoke('safety', { action: 'report', target_type: target.type, target_id: target.id,...(target.noteKey?{note_key:target.noteKey}:{}), reason });if(result?.data?.success!==true)throw Error('Report was not confirmed. Your details are still here.');setSent(true);} catch (e) {setError(momentError(e));} finally {setBusy(false);}}
  return <Dialog open onOpenChange={(v) => {if (!v && !busy) onClose();}}><DialogContent className="moment-report"><DialogHeader><DialogTitle>{sent ? 'Report received' : 'Report this moment'}</DialogTitle><DialogDescription>{sent ? 'The PUBLIC team can review it in the moderation inbox.' : 'Tell us about unsafe content, harassment, copyright, or spam.'}</DialogDescription></DialogHeader>{sent ? <button className="moment-primary" type="button" onClick={onClose}>Done</button> : <><textarea aria-label="Report details" maxLength={2000} rows={4} value={reason} onChange={(e) => setReason(e.target.value)} />{error && <p role="alert">{error}</p>}<button className="moment-primary" type="button" disabled={busy || reason.trim().length < 3} onClick={send}>{busy ? 'Sending…' : 'Send report'}</button></>}</DialogContent></Dialog>;
}
export default function Moments() {
  return <MomentsExperience />;
}
export function MomentsExperience() {
  const { id } = useParams(),[params, setParams] = useSearchParams(),{ user } = useAuth(),safety = useSafety(),player = usePlayer(),nav = useNavigate();const view = params.get('view');
  const pendingFollows=usePendingFollows(user?.id);
  const legacyHome=!id?legacyHomeMomentOwner(params):'';
  const scope=legacyHome?(legacyHome===user?.id?'mine':'following'):!id&&['mine','following'].includes(view)?view:'discover';
  const trackFilter = id ? '' : params.get('song') || '';
  const swipeDiscover=scope!=='discover'||!!(id||params.get('author')||trackFilter);
  const authorFilter=id||legacyHome?'':params.get('author')||'',recentOnly=!!authorFilter&&params.get('recent')==='1';
  const unified=recentOnly&&params.get('updates')==='1';
  const openNote=unified&&params.get('kind')==='note';
  const mergedTab=!id&&!authorFilter&&!trackFilter;
  const rawStart=params.get('start')||'',startId=(unified||mergedTab)&&/^[A-Za-z0-9_-]{1,100}$/.test(rawStart)?rawStart:'';
  const startNoteRaw=mergedTab&&!startId&&scope!=='discover'?params.get('startNote')||'':'';
  const startNote=readHomeNoteAnchor(startNoteRaw)||(legacyHome&&params.get('kind')==='note'?{owner:legacyHome}:null);
  const discoverNotes=mergedTab&&scope==='discover';
  const sharedNote=unified?params.get('note')||'':'';
  const homeNotes=useHomeNotes(unified||mergedTab?user?.id:undefined,{author:unified?authorFilter:scope==='mine'?user?.id||'':'',sharedNote,discover:discoverNotes});
  const feedNotes=(unified||mergedTab?homeNotes.people:[]).filter(row=>row.note&&!safety.blocked.has(row.user_id)&&(unified?row.user_id===authorFilter:scope==='mine'?row.user_id===user?.id:discoverNotes||row.user_id!==user?.id));
  const noteOwner=unified?feedNotes[0]:null;

  const requestedReel=useRef(null),edgeGesture=useRef(null),retryAppend=useRef(false),wheelGesture=useRef({x:0,y:0,last:0}),lastDiscover=useRef(null);
  const feedIdentity=JSON.stringify([user?.id,id,scope,trackFilter,authorFilter,recentOnly,startId,openNote,sharedNote,startNoteRaw,legacyHome]);
  const postsFor=useRef(feedIdentity);
  const [posts, setPosts] = useState([]),[loading, setLoading] = useState(true),[more, setMore] = useState(false),[offset, setOffset] = useState(0),[error, setError] = useState(''),[notice, setNotice] = useState(''),[composer, setComposer] = useState(false),[seed, setSeed] = useState(null),[active, setActive] = useState(null),[comments, setComments] = useState(new Set()),[report, setReport] = useState(null),[busy, setBusy] = useState(''),[following, setFollowing] = useState(new Set());
  const quotaLimited=error==='Moments is temporarily limited. Please try again later.';
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
  useEffect(() => {const mq = window.matchMedia('(max-width: 767px)');const update = () => setMobile(mq.matches);update();mq.addEventListener('change', update);return () => mq.removeEventListener('change', update);}, []);
  const generation = useRef(0),loadLock = useRef(false),actionLock = useRef(false),sentinel = useRef(null),feed = useRef(null),live = useRef(true),followingVersion = useRef(0);
  useEffect(() => {live.current = true;return () => {live.current = false;generation.current++;};}, []);
  const login = (tab = scope) => {
    const query = new URLSearchParams();
    if (!id && tab !== 'discover') query.set('view', tab);
    if (trackFilter) query.set('song', trackFilter);
    if(tab===scope&&mergedTab){
      if(startId)query.set('start',startId);
      if(startNoteRaw)query.set('startNote',startNoteRaw);
    }
    const path = id ? '/moments/' + encodeURIComponent(id) : '/moments' + (query.size ? '?' + query : '');
    nav('/login?returnTo=' + encodeURIComponent(path));
  };
  const load = useCallback(async (append = false) => {
    if (append && loadLock.current) return;
    const version=append?generation.current:++generation.current;
    loadLock.current=true;retryAppend.current=append;setLoading(true);setError('');
    try{
      const result=openNote?{items:[]}:id?await readMoments('get',{id}):await readMoments('feed',{scope:authorFilter?'author':scope,user_id:authorFilter,recent:recentOnly,track_id:trackFilter,offset:append?offset:0,...(!append&&startId?{start_id:startId}:{})});
      if(!live.current||version!==generation.current)return;
      if(id&&!result.post?.id)throw new Error('This moment is unavailable.');
      let items=id?[result.post]:result.items;
      if(!append&&startId){
        if(authorFilter&&!items.some(post=>post.id===startId)){
          try{
            const {post}=await readMoments('get',{id:startId});
            if(post?.user_id===authorFilter&&momentAvailable(post)&&(post._recent_until??Date.parse(post.created_date)+86400000)>Date.now())items=[post,...items];
          }catch{/* The rest of this person's available Moments can still open. */}
        }
        items=selectedMomentFirst(items,startId);
      }
      if(!live.current||version!==generation.current)return;
      postsFor.current=feedIdentity;
      setPosts(old=>append?[...old,...items.filter(item=>!old.some(previous=>previous.id===item.id))]:items);
      setMore(!!result.has_more);setOffset(result.next_offset||0);
      if(result.stale)setNotice(MOMENTS_PAUSED_NOTICE);
    }catch(e){
      if(append&&momentsCreditError(e)){
        if(live.current&&version===generation.current){setNotice(MOMENTS_PAUSED_NOTICE);setMore(false);}
        return;
      }
      if(!append&&startId&&mergedTab&&live.current&&version===generation.current){
        try{
          const {post}=await readMoments('get',{id:startId,feed_scope:scope});
          if(post?.id===startId&&live.current&&version===generation.current){postsFor.current=feedIdentity;setPosts([post]);}
        }catch{/* Keep the feed error and let the viewer retry. */}
      }
      if(live.current&&version===generation.current)setError(momentError(e));
    }
    finally{if(version===generation.current){loadLock.current=false;if(live.current)setLoading(false);}}
  },[id,scope,trackFilter,offset,authorFilter,recentOnly,startId,openNote,mergedTab,feedIdentity]);
  useEffect(() => {requestedReel.current=null;setNoteDiscussion(null);setPosts([]);setMore(false);setNotice('');setOffset(0);setActive(null);setComments(new Set());setEditingHomeNote(false);if (feed.current) feed.current.scrollTop = 0;setReelIndex(0);load(false);}, [feedIdentity,safety.blocked]);
  useEffect(()=>{
    const version=++followingVersion.current;setFollowing(new Set());
    if(!user?.id)return;
    const query={follower_id:user.id,...(unified?{following_id:authorFilter}:{})};
    const followRead=unified
      ? base44.entities.Follow.filter(query,'-created_date',1).then(page=>Array.isArray(page)?page:page?.items||[])
      : readAllPages(opts=>base44.entities.Follow.filter(query,{sort:'-created_date',...opts}));
    followRead.then(rows=>{if(live.current&&version===followingVersion.current)setFollowing(new Set(rows.map(row=>row.following_id)));}).catch(()=>{});
    const sync=({detail})=>{if(detail?.uid===user?.id&&detail.followingId&&typeof detail.following==='boolean'){followingVersion.current++;setFollowing(old=>{const next=new Set(old);if(detail.following)next.add(detail.followingId);else next.delete(detail.followingId);return next;});setNotice('');}};
    window.addEventListener('follows:changed',sync);return()=>window.removeEventListener('follows:changed',sync);
  },[user?.id,unified,authorFilter]);
  useEffect(() => {if (composer || report) setActive(null);}, [composer, report]);
  useEffect(() => {const el = sentinel.current;if (!el || !more || loading || error || typeof IntersectionObserver === 'undefined') return;const observer = new IntersectionObserver((entries) => {if (entries[0]?.isIntersecting) load(true);}, { root: feed.current, rootMargin: '300px' });observer.observe(el);return () => observer.disconnect();}, [more, loading, error, load]);
  function create(track = null,resume = false) {if (!user) {login();return;}setActive(null);player.pausePlayback?.();setSeed(track);setComposer(resume?'draft':true);}
  async function action(key, fn) {if (actionLock.current) return false;actionLock.current = true;setBusy(key);setNotice('');try {await fn();return true;} catch (e) {if (live.current) setNotice(momentError(e));return false;} finally {actionLock.current = false;if (live.current) setBusy('');}}
  function reactToMoment(p,emoji) {if (!user) {login();return;}return action(p.id, async () => {const result = await momentsApi('react', { id: p.id, emoji });if (live.current) setPosts((old) => old.map((x) => x.id === p.id ? { ...x, ...result } : x));});}
  function follow(p) {if (!user) {login();return;}if(!following.has(p.user_id)&&pendingFollows.isPending(p.user_id)){setNotice(pendingFollows.cancel(p.user_id)?'Pending follow cancelled.':'Follow is syncing. Please wait.');return;}action(p.id, async () => {try{const result=await setFollowState(base44,user.id,p.user_id,!following.has(p.user_id));setFollowing(old=>{const next=new Set(old);if(result.following)next.add(p.user_id);else next.delete(p.user_id);return next;});window.dispatchEvent(new CustomEvent('follows:changed',{detail:{uid:user.id,followingId:p.user_id,following:result.following}}));}catch(error){setNotice(followError(error));}});}
  function remove(p) {if (!window.confirm('Delete this moment?')) return;action(p.id, async () => {await momentsApi('delete', { id: p.id });setPosts((old) => old.filter((x) => x.id !== p.id));setActive(null);window.dispatchEvent(new CustomEvent('moments:changed',{detail:{type:'deleted',id:p.id}}));if (id) nav('/moments');});}
  function block(p) {if (!user) {login();return;}if (!window.confirm('Block this creator and hide their content?')) return;action(p.id, async () => {await base44.functions.invoke('safety', { action: 'block', user_id: p.user_id, blocked: true });await safety.reload();setPosts((old) => old.filter((x) => x.user_id !== p.user_id));});}
  function share(p) {action(p.id, async () => {const result = await shareLink({ title: 'A moment on PUBLIC', text: p.caption || 'Life sounds better together.', url: window.location.origin + '/moments/' + encodeURIComponent(p.id) });if (result === 'copied') setNotice('Moment link copied.');});}
  const [momentReactionMenu,setMomentReactionMenu]=useState(null);
  const [reelIndex, setReelIndex] = useState(0);
  const [momentsMuted, setMomentsMuted] = useState(false);
  const [editingHomeNote,setEditingHomeNote]=useState(false);
  const [shareChooser,setShareChooser]=useState(false);
  const [noteDiscussion,setNoteDiscussion]=useState(null);
  const shareTrigger=useRef(null);
  const tapTracker=useRef(null),[heartGesture,setHeartGesture]=useState(null);
  if(!tapTracker.current)tapTracker.current=createMomentDoubleTap();
  const [now,setNow]=useState(Date.now);
  const visiblePosts=(postsFor.current===feedIdentity?posts:[]).filter(post=>!safety.blocked.has(post.user_id)&&momentAvailable(post,now)&&(!recentOnly||(post._recent_until??Date.parse(post.created_date)+86400000)>now));
  const viewed=useRef(new Set());
  const waitingForNotes=(openNote||mergedTab||unified)&&homeNotes.loading;
  const shownFeed=useRef(null);
  const anchorFound=startId?visiblePosts.some(post=>post.id===startId):startNote?feedNotes.some(row=>matchesMomentNoteAnchor(row,startNote)):false;
  // On a Home handoff, don't start a different reel while the exact requested one is still loading.
  const openingHomeUpdate=mergedTab&&shownFeed.current!==feedIdentity&&!anchorFound&&
    Boolean(startId&&(loading||!error&&postsFor.current!==feedIdentity)||startNote&&homeNotes.loading);
  const entries=openingHomeUpdate?[]:mergeUpdateReels(visiblePosts,feedNotes,{author:authorFilter,openNote,startId,startNote});
  const unavailableHomeUpdate=!openingHomeUpdate&&!anchorFound
    ? (mergedTab&&startId&&!loading&&!error?'That Moment isn’t available.':
       startNote&&!homeNotes.loading&&!homeNotes.failed&&!homeNotes.limited?'That Note isn’t available.':'')
    : '';
  const [closedAnchorNotice,setClosedAnchorNotice]=useState(null);
  const lastLayout=useRef(null),feedTouched=useRef('');
  // On first entry to a tab, late Notes must not silently skip the first update.
  // Once the viewer interacts or the initial feed settles, preserve their exact reel.
  const initialStart=lastLayout.current?.identity===feedIdentity&&!lastLayout.current.settled&&feedTouched.current!==feedIdentity&&reelIndex===0;
  const currentReel=lastLayout.current?.identity===feedIdentity&&!initialStart
    ? reconcileReelIndex(lastLayout.current.entries,entries,reelIndex)
    : 0;
  useLayoutEffect(()=>{
    const previous=lastLayout.current,list=feed.current;
    lastLayout.current={identity:feedIdentity,entries,settled:!loading&&!waitingForNotes&&(postsFor.current===feedIdentity||!!error)};
    if(!openingHomeUpdate)shownFeed.current=feedIdentity;
    if(!list)return;
    if(previous?.identity!==feedIdentity||initialStart){if(list.scrollTop!==0)list.scrollTo({top:0,behavior:'instant'});if(reelIndex!==0)setReelIndex(0);return;}
    if(currentReel===reelIndex)return;
    const target=list.querySelectorAll(':scope > .reel')[currentReel];
    if(target)list.scrollTo({top:list.scrollTop+target.getBoundingClientRect().top-list.getBoundingClientRect().top,behavior:'instant'});
    setReelIndex(currentReel);
  },[feedIdentity,entries,currentReel,reelIndex,openingHomeUpdate,initialStart,loading,waitingForNotes,error]);
  const reelCount=entries.length,hasReels=reelCount>0;
  const [chromeVisible,setChromeVisible]=useState(true);
  const chromeTimer=useRef(null),chromeHeader=useRef(null),chromeBack=useRef(null);
  const chromeHidden=hasReels&&!chromeVisible&&!shareChooser;
  function revealChrome(){
    setChromeVisible(true);
    clearTimeout(chromeTimer.current);
    if(hasReels)chromeTimer.current=setTimeout(()=>{
      const focused=document.activeElement;
      if(chromeHeader.current?.matches(':hover')||focused?.matches(':focus-visible')&&(chromeHeader.current?.contains(focused)||chromeBack.current===focused))return;
      setChromeVisible(false);
    },4500);
  }
  useEffect(()=>{
    revealChrome();return()=>clearTimeout(chromeTimer.current);
  },[scope,id,authorFilter,startId,hasReels]);
  const noteActive=entries[currentReel]?.kind==='note';
  useEffect(()=>{if(noteActive)setActive(null);},[noteActive,currentReel]);
  const viewingPost=visiblePosts.find(post=>post.id===active);
  useEffect(()=>{viewed.current.clear();},[user?.id]);
  useEffect(()=>{setNow(Date.now());},[posts]);
  useEffect(()=>{if(!viewingPost||!user?.id||viewed.current.has(viewingPost.id))return;const timer=setTimeout(()=>{const viewer=user.id,postId=viewingPost.id;viewed.current.add(postId);momentsApi('seen',{id:postId}).then(()=>window.dispatchEvent(new CustomEvent('moments:seen',{detail:{viewer_id:viewer,post_id:postId}}))).catch(()=>viewed.current.delete(postId));},1000);return()=>clearTimeout(timer);},[viewingPost?.id,user?.id]);
  useEffect(()=>{const refresh=()=>{if(!document.hidden)setNow(Date.now());};document.addEventListener('visibilitychange',refresh);const next=nextMomentDeadline(posts);let timer;if(Number.isFinite(next))timer=setTimeout(refresh,Math.max(1,Math.min(60000,next-Date.now()+10)));return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',refresh);};},[posts,now]);
  useEffect(()=>{if(active&&!visiblePosts.some(post=>post.id===active))setActive(null);},[visiblePosts.length,active]);
  useEffect(()=>{if(params.get('create')==='1'&&user?.id){player.pausePlayback?.();setComposer(true);const next=new URLSearchParams(params);next.delete('create');setParams(next,{replace:true});}},[user?.id,params.get('create')]);
  useEffect(() => {
    function closeOutside(event) {
      feed.current?.querySelectorAll('.reel-menu[open]').forEach((menu) => {
        if (!menu.contains(event.target)) menu.open = false;
      });
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);

  useEffect(() => {
    feed.current?.querySelectorAll('.reel-menu[open]').forEach((menu) => {menu.open = false;});
  }, [currentReel]);

  function updateReelIndex() {
    const list = feed.current;
    if(list?.clientHeight){
      const index=Math.max(0,Math.min(reelCount-1,Math.round(list.scrollTop/list.clientHeight)));
      if(index!==reelIndex&&hasReels){tapTracker.current.cancel();clearTimeout(chromeTimer.current);setChromeVisible(false);}
      setReelIndex(index);
    }
  }

  function scrollToReel(index){
    feedTouched.current=feedIdentity;
    const list=feed.current,target=list?.querySelectorAll(':scope > .reel')[index];
    if(!target)return;
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top=list.scrollTop+target.getBoundingClientRect().top-list.getBoundingClientRect().top;
    list.scrollTo({top,behavior:reduce?'auto':'smooth'});
  }
  useEffect(()=>{
    const target=requestedReel.current;
    if(target==null||loading)return;
    requestedReel.current=null;
    if(target<reelCount)scrollToReel(target);
  },[reelCount,loading]);
  function moveReel(direction){
    const list=feed.current;
    if(!list?.clientHeight||requestedReel.current!=null)return;
    const index=Math.min(Math.max(0,reelCount-1),Math.round(list.scrollTop/list.clientHeight));
    const next=moveInUpdateFeed(index,direction,reelCount,{more});
    if(next.kind==='scroll')scrollToReel(next.index);
    else if(next.kind==='load'){requestedReel.current=next.index;load(true);}
  }
  function handleFeedKeys(event){
    if(event.target!==event.currentTarget||event.altKey||event.ctrlKey||event.metaKey)return;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)){
      event.preventDefault();moveReel(['ArrowUp','ArrowLeft'].includes(event.key)?-1:1);
    }
  }
  function edgeDirection(direction){
    const list=feed.current;
    if(list&&direction>0&&more&&!loading&&list.scrollHeight-list.scrollTop-list.clientHeight<5)moveReel(1);
  }
  const viewerDialogOpen=!!(composer||report||shareChooser||comments.size||noteDiscussion||editingHomeNote);
  function startEdgeGesture(event){
    edgeGesture.current=null;
    if(viewerDialogOpen||event.touches.length!==1||event.target.closest?.('button:not(.moment-story-edge),a,input,textarea,summary,[role="dialog"],.reel-caption-wrap'))return;
    const point=event.touches[0];edgeGesture.current={x:point.clientX,y:point.clientY,id:point.identifier};
  }
  function openDiscover(){
    const now=Date.now();
    if(!swipeDiscover||viewerDialogOpen||lastDiscover.current!==null&&now-lastDiscover.current<400)return;
    lastDiscover.current=now;tapTracker.current.cancel();setActive(null);setParams({view:'discover'},{replace:true});
  }
  function handleFeedWheel(event){
    if(event.ctrlKey||viewerDialogOpen||event.target.closest?.('a,button,summary,input,textarea,.reel-caption-wrap'))return;
    if(swipeDiscover&&event.deltaX>0&&event.deltaX>=Math.abs(event.deltaY)*1.45){
      const acc=wheelGesture.current,now=event.timeStamp;
      if(now-acc.last>200){acc.x=0;acc.y=0;}
      const multiplier=event.deltaMode===1?16:event.deltaMode===2?(feed.current?.clientWidth||300):1;
      acc.x+=event.deltaX*multiplier;acc.y+=event.deltaY*multiplier;acc.last=now;
      if(isMomentDiscoverSwipe(-acc.x,acc.y)){acc.x=0;acc.y=0;openDiscover();}
      return;
    }
    if(Math.abs(event.deltaY)>25&&Math.abs(event.deltaY)>Math.abs(event.deltaX))edgeDirection(event.deltaY>0?1:-1);
  }
  function endEdgeGesture(event){
    const start=edgeGesture.current;edgeGesture.current=null;
    const point=event.changedTouches[0];
    if(!start||!point||point.identifier!==start.id||viewerDialogOpen)return;
    const dx=point.clientX-start.x,dy=point.clientY-start.y;
    if(swipeDiscover&&isMomentDiscoverSwipe(dx,dy)){
      openDiscover();return;
    }
    if(Math.abs(dy)>55&&Math.abs(dy)>Math.abs(dx)*1.35)edgeDirection(dy<0?1:-1);
  }
  function gesturePoint(event,checkTarget=true){
    if(checkTarget&&event.target.closest?.('button:not(.moment-tap-surface),a,summary,input,textarea,select,[role="dialog"],.reel-caption-wrap'))return null;
    const reel=event.target.closest?.('.reel[data-reel-key]');
    return {key:reel?.dataset.reelKey,x:event.clientX,y:event.clientY,at:event.timeStamp,id:event.pointerId,type:event.pointerType};
  }
  function startHeartGesture(event){
    if(!event.isPrimary||event.button!==0||composer||report||shareChooser||comments.size||noteDiscussion||editingHomeNote){
      tapTracker.current.cancel();return;
    }
    const point=gesturePoint(event);
    const entry=entries[currentReel];
    const owner=entry?.kind==='note'?entry.person.user_id:entry?.post?.user_id;
    if(!point?.key||point.key!==entry?.key||owner===user?.id){tapTracker.current.cancel();return;}
    tapTracker.current.start(point);
  }
  function endHeartGesture(event){
    const key=tapTracker.current.end(gesturePoint(event));
    if(key&&key===entries[currentReel]?.key)setHeartGesture(old=>({key,count:(old?.count||0)+1,flash:!!user?.id}));
  }
  function flashHeart(key){
    if(heartGesture?.key!==key||!heartGesture.flash)return null;
    return <span key={heartGesture.count} className="moment-double-heart" aria-hidden="true"
      onAnimationEnd={()=>setHeartGesture(old=>old?.count===heartGesture.count?{...old,flash:false}:old)}><Heart size={76} fill="currentColor"/></span>;
  }
  function dismissComments(postId) {
    setComments((old) => {
      const next = new Set(old);
      next.delete(postId);
      return next;
    });
  }
  function openShareChooser(){
    if(!user?.id){login();return;}
    clearTimeout(chromeTimer.current);setChromeVisible(true);setActive(null);setShareChooser(true);
  }
  function closeShareChooser(){
    setShareChooser(false);revealChrome();globalThis.requestAnimationFrame?.(()=>shareTrigger.current?.focus({preventScroll:true}));
  }
  function renderNote(owner,index,key){
    return <article key={key} className="reel reel-public-note" data-reel-key={key} aria-label={'Note by '+name(owner.author)}>
      {flashHeart(key)}
      {Math.abs(index-currentReel)<=1&&<Suspense fallback={<p className="reels-state" role="status">Opening note…</p>}>
        <PublicNotes profileId={owner.user_id} isOwn={user?.id===owner.user_id} presentation="moment-reel" reelAuthor={owner.author} muted={momentsMuted} onMute={()=>setMomentsMuted(value=>!value)} onUseSong={create} followingCreator={following.has(owner.user_id)} followPending={!following.has(owner.user_id)&&pendingFollows.isPending(owner.user_id)} followBusy={busy===owner.note.id} onFollowCreator={owner.user_id!==user?.id?()=>follow({id:owner.note.id,user_id:owner.user_id}):undefined} heartRequest={heartGesture?.key===key?heartGesture.count:0} selected={currentReel===index} active={currentReel===index&&!comments.size&&!editingHomeNote&&!noteDiscussion&&!shareChooser&&!composer&&!report} homeNote={owner.note} onDiscuss={()=>{setActive(null);setNoteDiscussion(owner);}} onShare={()=>action(owner.note.id,async()=>{
          const result=await shareLink({title:'A Note on PUBLIC',url:window.location.origin+noteMomentPath(owner.user_id,owner.note)});
          if(result==='copied')setNotice('Note link copied.');
        })} onReport={()=>setReport({type:'note',id:owner.user_id,noteKey:JSON.stringify([owner.note.id,owner.note.expires_at])})} onBlock={()=>block({id:owner.note.id,user_id:owner.user_id})} onEdit={()=>{setActive(null);setEditingHomeNote(true);}}/>
      </Suspense>}
    </article>;
  }
  return <div className="public-reels" data-moments-idle={chromeHidden||undefined} onPointerMove={event=>{if(!chromeHidden||event.pointerType!=='mouse')return;const top=event.currentTarget.getBoundingClientRect().top;if(event.clientY-top<72)revealChrome();}}>
    {chromeHidden&&<button type="button" className="reels-reveal-chrome" style={{width:'100%'}} aria-label="Show Moments controls" onPointerEnter={event=>{if(event.pointerType==='mouse')revealChrome();}} onClick={event=>{revealChrome();if(event.detail===0)requestAnimationFrame(()=>chromeHeader.current?.querySelector('[aria-pressed="true"],a,button')?.focus({preventScroll:true}));}}/>}
    <button ref={chromeBack} type="button" className="reels-back" inert={chromeHidden?'':undefined} aria-hidden={chromeHidden||undefined} tabIndex={chromeHidden?-1:0} onBlur={revealChrome} aria-label="Back" title="Back"
      onClick={() => window.history.state?.idx > 0 ? nav(-1) : nav(id ? '/moments' : '/', { replace: true })}>
      <ArrowLeft size={22} aria-hidden="true" />
    </button>
    <header className="reels-header" ref={chromeHeader} inert={chromeHidden?'':undefined} aria-hidden={chromeHidden||undefined} onPointerEnter={event=>{if(event.pointerType==='mouse')clearTimeout(chromeTimer.current);}} onPointerLeave={event=>{if(event.pointerType==='mouse')revealChrome();}} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))revealChrome();}}>
      <h1 className="sr-only">Moments</h1>
      <nav className={"reels-tabs"+(authorFilter||id?" is-context":"")} aria-label="Moments feed">
        {authorFilter?<><Link tabIndex={chromeHidden?-1:0} to={user?.id?"/moments?view=following":"/moments"}>Moments</Link><span className="moment-person-title">{visiblePosts[0]?.author?.display_name||noteOwner?.author?.display_name||noteOwner?.author?.username||'Recent Moments'}</span></>:id ? <Link tabIndex={chromeHidden?-1:0} to="/moments"><ArrowLeft className="hidden md:block" size={16} />All moments</Link> :
        [['discover', 'Discover'], ['following', 'Following'], ['mine', 'Mine']].map(([tab, label]) =>
        <button key={tab} type="button" tabIndex={chromeHidden?-1:0} aria-pressed={scope === tab} onClick={() => {
          if(tab===scope)return;
          if (tab !== 'discover' && !user) {login(tab);return;}
          const next=new URLSearchParams();next.set('view',tab);if(trackFilter)next.set('song',trackFilter);setParams(next,{replace:true});
        }}>{label}</button>)}
      </nav>
      <button ref={shareTrigger} type="button" tabIndex={chromeHidden?-1:0} className="moment-primary reels-share-add" aria-label="Share a Note or Moment" aria-haspopup="dialog" aria-expanded={shareChooser} onClick={openShareChooser}><Plus size={22} aria-hidden="true"/></button>
    </header>
    {trackFilter && <div className="reels-filter">Moments using this song<button type="button" onClick={() => setParams({ view: scope }, { replace: true })}>Clear</button></div>}
    {(notice||unavailableHomeUpdate&&closedAnchorNotice!==feedIdentity)&&<div className="reels-notice" role="status">{notice||unavailableHomeUpdate}<button type="button" onClick={()=>{if(notice)setNotice('');else setClosedAnchorNotice(feedIdentity);}} aria-label="Dismiss message">×</button></div>}
    <div key={feedIdentity} className="reels-feed" ref={feed} tabIndex={0} role="region" aria-label="Moments feed" onPointerDown={event=>{feedTouched.current=feedIdentity;startHeartGesture(event);}} onPointerMove={event=>tapTracker.current.move(gesturePoint(event,false))} onPointerUp={endHeartGesture} onPointerCancel={()=>tapTracker.current.cancel()} onScroll={updateReelIndex} onKeyDown={event=>{feedTouched.current=feedIdentity;handleFeedKeys(event);}} onTouchStart={event=>{feedTouched.current=feedIdentity;startEdgeGesture(event);}} onTouchEnd={endEdgeGesture} onTouchCancel={()=>{edgeGesture.current=null;}} onWheel={event=>{feedTouched.current=feedIdentity;handleFeedWheel(event);}}>
      {entries.map((entry,index)=>{
        if(entry.kind==='note')return renderNote(entry.person,index,entry.key);
        const post=entry.post;
        return <article key={entry.key} className="reel" data-reel-key={entry.key}>
        {flashHeart(entry.key)}
        <MomentMedia reelControls swipeDiscover={swipeDiscover} viewerForeground={index===currentReel&&!composer&&!report&&!shareChooser&&!comments.size&&!noteDiscussion&&!editingHomeNote} post={post} muted={momentsMuted} onToggleMute={() => setMomentsMuted((value) => !value)} active={active === post.id} onActive={(value) => setActive((old) => value ? post.id : old === post.id ? null : old)} />
        <ReelOverlay actionsLabel="Moment actions" info={<>
            <ReelByline ownerId={post.user_id} person={post.author} temporary={post.lifetime==='24h'}
              active={index===currentReel&&!viewerDialogOpen} following={following.has(post.user_id)} followPending={!following.has(post.user_id)&&pendingFollows.isPending(post.user_id)} followBusy={busy===post.id}
              onFollow={user?.id!==post.user_id?()=>follow(post):undefined}/>
            {post.artist_promotion && post.track && <>
              <button type="button" className="mt-2 flex min-h-11 w-full items-center justify-between rounded-lg bg-white px-3 text-sm font-bold text-black" disabled={busy===post.id} onClick={()=>action(post.id, async()=>{
                const song=await base44.entities.Track.get(post.track.id);
                if(!song?.audio_url)throw Error('This song is unavailable.');
                setActive(null);
                player.playTrackAt([song],0);
              })}>Play <ChevronUp size={16} className="rotate-90" aria-hidden="true" /></button>
              <small className="text-xs">Artist promotion</small>
            </>}
            {post.caption && <ReelCaption text={post.caption} />}
          </>} actions={<>
            <div className="reel-playback-slot"/>
            <NoteReactions reel compact active={index===currentReel&&!composer&&!report&&!shareChooser&&!comments.size} canReact={user?.id!==post.user_id} moment={{id:post.id,busy:busy===post.id,reactions:post.reactions||{mine:post.liked?'❤️':'',total:post.like_count||0,counts:[]}}} onMomentReact={emoji=>reactToMoment(post,emoji)} heartRequest={heartGesture?.key===entry.key?heartGesture.count:0} reactionRequest={momentReactionMenu?.id===post.id?momentReactionMenu.request:0}/>
            <ReelDiscussion id={'discussion-trigger-'+post.id} open={comments.has(post.id)} onClick={()=>{setActive(null);setComments(old=>new Set(old).add(post.id));}}/>
            <ReelShare disabled={busy===post.id} onClick={()=>share(post)}/>
            <ReelMenu>
              <ReelSongOptions track={post.track} onUse={create}/>
                {user?.id!==post.user_id&&<button type="button" onClick={()=>setMomentReactionMenu(old=>({id:post.id,request:(old?.request||0)+1}))}>React with emoji</button>}
                {post.can_delete && <button type="button" disabled={!!busy} onClick={() => remove(post)}><Trash2 size={16} />Delete moment</button>}
                {user && user.id !== post.user_id && <>
                  <button type="button" onClick={() => setReport({ type: 'moment', id: post.id, userId: post.user_id })}><Flag size={16} />Report moment</button>
                  <button type="button" disabled={!!busy} onClick={() => block(post)}><ShieldOff size={16} />Block creator</button>
                </>}
                <Link to={'/moments/' + post.id}><ExternalLink size={17} />Open moment</Link>
            </ReelMenu>
            {post.track && <Link className="reel-track-art" to={'/track/' + post.track.id} aria-label={'Open ' + post.track.title + (post.track.artist ? ' by ' + post.track.artist : '')} title={post.track.title}>
              <SongArtwork url={post.track.cover_art_url} />
            </Link>}
          </>}/>
      </article>;})}
      {!openingHomeUpdate && !loading && !waitingForNotes && !homeNotes.loading && !more && !reelCount && !error && !(mergedTab&&(homeNotes.failed||homeNotes.limited)) && <section className="reels-state">
        <Music2 size={34} /><h2>{openNote?(!user?.id&&sharedNote?'Sign in to see this Note.':homeNotes.failed?'Couldn’t open this Note.':'This Note isn’t available.'):authorFilter?'All caught up.':scope === 'following' ? 'Your people, your soundtrack.' : scope === 'mine' ? 'This is your space.' : 'Every moment starts somewhere.'}</h2>
        <p>{openNote?(homeNotes.failed?'Try again to load the Note.':'Notes expire after 24 hours and can be removed by the person who posted them.'):authorFilter?'No recent Moments are available from this person.':scope === 'following' ? 'Follow creators to see their Notes and Moments here.' : 'Share a photo or video with a song from PUBLIC.'}</p>
        {openNote ? (!user?.id&&sharedNote?<Link className="moment-primary" to={'/login?returnTo='+encodeURIComponent('/moments?'+params.toString())}>Sign in</Link>:homeNotes.failed?<button type="button" className="moment-primary" onClick={homeNotes.retry}>Try again</button>:<Link to="/" className="moment-primary">Back to Home</Link>) : <button className="moment-primary" type="button" onClick={() => create()}><Plus size={18} />Post a moment</button>}
      </section>}
      {openingHomeUpdate&&<p className="reels-state" role="status">{startNote?'Opening Note…':'Opening Moment…'}</p>}
      {!openingHomeUpdate&&loading&&<p className={reelCount?'reels-footer':'reels-state'} role="status"><Loader2 size={20} className="animate-spin" />{reelCount?'Loading more Moments…':'Finding Moments…'}</p>}
      {!openingHomeUpdate&&waitingForNotes&&!loading&&!reelCount&&<p className="reels-state" role="status"><Loader2 size={20} className="animate-spin" />{openNote?'Opening Note…':'Finding Notes…'}</p>}
      {mergedTab&&!error&&(homeNotes.failed||homeNotes.limited)&&<div className={reelCount?'reels-footer':'reels-state'} role="status"><p>{homeNotes.limited?(reelCount?"Showing available song Notes and Moments.":"No available song Notes yet. Other updates will return when service resumes."):(reelCount?"Some Notes couldn’t refresh. Available updates are still shown.":"Notes are temporarily unavailable.")}</p></div>}
      {error && <div className={reelCount ? 'reels-footer' : 'reels-state'} role="status"><p>{quotaLimited?(reelCount?"Showing the updates available right now.":"Some Moments and Notes are temporarily unavailable."):error}</p>{!quotaLimited&&<AutoRecover scope="moments-feed" disabled={loading} run={()=>load(retryAppend.current)}/>} {id && <Link to="/moments">Browse moments</Link>}</div>}
      <div ref={sentinel} className="reels-sentinel" />
      {more && !loading && !error && <div className="reels-footer"><button type="button" onClick={() => load(true)}>Load more moments</button></div>}
    </div>
    {reelCount > 1 && <span className="sr-only" role="status" aria-atomic="true">Update {Math.min(currentReel+1,reelCount)} of {reelCount}</span>}
    {noteDiscussion&&<Dialog open onOpenChange={open=>{if(!open)setNoteDiscussion(null);}}>
      <DialogContent showClose={false} onCloseAutoFocus={event=>{event.preventDefault();document.getElementById('note-discussion-'+noteDiscussion.note.id)?.focus();}} className={'moment-discussion-dialog moment-note-discussion '+(mobile?'moment-comments-sheet':'reels-comments')}>
        <div className="reels-discussion-panel">
          <DialogHeader className="discussion-header"><DialogTitle>Comments</DialogTitle><DialogDescription className="sr-only">Comments on this Note.</DialogDescription><DialogClose className="moment-gif-close moment-comments-close" aria-label="Close comments"><X size={18}/></DialogClose></DialogHeader>
          <MomentComments mobile={mobile} post={{id:noteDiscussion.note.id,discussion:{note_owner:noteDiscussion.user_id,note_key:JSON.stringify([noteDiscussion.note.id,noteDiscussion.note.expires_at])}}} onReport={target=>{setNoteDiscussion(null);setReport(target);}}/>
        </div>
      </DialogContent>
    </Dialog>}
    {visiblePosts.filter((post) => comments.has(post.id)).map((post) => <Dialog key={post.id} open onOpenChange={(open) => {if (!open) dismissComments(post.id);}}>
      <DialogContent showClose={false} className={'moment-discussion-dialog ' + (mobile ? 'moment-comments-sheet' : 'reels-comments')} onOpenAutoFocus={(event) => {
        event.preventDefault();
        document.getElementById('discussion-title-' + post.id)?.focus();
      }} onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (!report) document.getElementById('discussion-trigger-' + post.id)?.focus();
      }}>
        {!mobile && post.media?.[0]?.url && <div className="moment-discussion-media">
          {post.media[0].type === 'video' ?
          <video src={post.media[0].url + '#t=0.1'} preload="metadata" muted playsInline /> :
          <img src={post.media[0].url} alt="" />}
        </div>}
        <div className="reels-discussion-panel">
          <DialogHeader className="discussion-header">
            <DialogTitle id={'discussion-title-' + post.id} tabIndex={-1}>Comments</DialogTitle>
            <DialogDescription className="sr-only">Comments on this Moment.</DialogDescription>
            <DialogClose className="moment-gif-close moment-comments-close" aria-label="Close comments"><X size={18} /></DialogClose>
          </DialogHeader>
          <MomentComments mobile={mobile} post={post} onReport={(target) => {dismissComments(post.id);setReport(target);}} />
        </div>
      </DialogContent>
    </Dialog>)}
  {shareChooser&&<ShareUpdateChooser hasDraft={!!getMomentDraft(user?.id)} hasNote={!!(homeNotes.people.some(row=>row.user_id===user?.id&&row.note))} onClose={closeShareChooser} onChoose={mode=>{setShareChooser(false);if(mode==='note')setEditingHomeNote(true);else create(null,mode==='draft');}}/>}
  {editingHomeNote&&<Suspense fallback={null}><PublicNotes profileId={user?.id} isOwn presentation="home-compose" onComposerClose={()=>setEditingHomeNote(false)}/></Suspense>}
  {composer && <MomentComposer key={user?.id} draftOwner={user?.id} resume={composer==='draft'} defaultLifetime={params.get('lifetime')==='24h'?'24h':'keep'} seedTrack={seed} artistId={user?.creator_role==="artist"?user.id:undefined} onClose={() => setComposer(false)} onPublished={(post) => {setComposer(false);setNotice('Your moment is live.');if (id || authorFilter || scope === 'following' || trackFilter) {nav('/moments?view=mine');} else {lastLayout.current=null;postsFor.current=feedIdentity;setPosts((old) => [post, ...old.filter((x) => x.id !== post.id)]);if (feed.current) feed.current.scrollTop = 0;setReelIndex(0);}}} />}{report && <ReportMoment target={report} onClose={() => setReport(null)} />}
 </div>;
}