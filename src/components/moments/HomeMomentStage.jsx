import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {ChevronLeft,ChevronRight,Heart,MessageCircle,UserRound,Flag,Loader2,X} from 'lucide-react';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {momentsApi,momentError} from '@/lib/momentsApi';
import {momentAvailable} from '@/lib/momentStories';
import {withReadTimeout} from '@/lib/readTimeout';
import MomentMedia from './MomentMedia';
import './home-moment-stage.css';

const CommentThread=lazy(()=>import('@/pages/Moments').then(module=>({default:module.MomentComments})));
const Report=lazy(()=>import('@/pages/Moments').then(module=>({default:module.ReportMoment})));

export default function HomeMomentStage({id,user,onClose,onStep,hasPrevious,hasNext,muted,onToggleMute}){
 const nav=useNavigate(),likeLock=useRef(false),seen=useRef(null),alive=useRef(true);
 const [post,setPost]=useState(null),[active,setActive]=useState(false),[comments,setComments]=useState(false),[report,setReport]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
  let current=true;
  withReadTimeout(momentsApi('get',{id}),12000).then(({post})=>{if(current){setPost(post);setError('');}}).catch(err=>{if(current)setError(momentError(err));});
  return()=>{current=false;};
 },[id,retry]);
 useEffect(()=>{
  if(!post||!user?.id||seen.current===post.id||!momentAvailable(post))return;
  seen.current=post.id;
  momentsApi('seen',{id:post.id}).then(()=>window.dispatchEvent(new CustomEvent('moments:seen',{detail:{viewer_id:user.id,post_id:post.id}}))).catch(()=>{seen.current=null;});
 },[post,user?.id]);
 function requireUser(){if(user?.id)return true;nav('/login?returnTo='+encodeURIComponent('/moments/'+id));return false;}
 async function like(){
  if(!post||!requireUser()||likeLock.current)return;
  const next=!post.liked;
  likeLock.current=true;setBusy(true);setNotice('');
  try{const result=await momentsApi('like',{id,liked:next});if(alive.current)setPost(old=>({...old,...result}));}
  catch(err){if(alive.current)setNotice(momentError(err));}
  finally{likeLock.current=false;if(alive.current)setBusy(false);}
 }
 return <div className="home-moment-stage" aria-label="Selected Moment">
  <div className="home-stage-header"><div><strong>{post?.author?.display_name||post?.author?.username||'Moment'}</strong>{post?.lifetime==='24h'&&<span>24 hours</span>}</div><button type="button" onClick={onClose} aria-label="Close Moment"><X size={19}/></button></div>
  {error?<div className="home-stage-feedback" role="status">{error}<button type="button" onClick={()=>{setError('');setRetry(n=>n+1);}}>Retry</button></div>:!post?<p className="home-stage-feedback" role="status"><Loader2 size={18} className="animate-spin"/>Opening Moment…</p>:!momentAvailable(post)?<p className="home-stage-feedback" role="status">This Moment has expired.</p>:<>
   <MomentMedia post={post} active={active} onActive={setActive} card muted={muted} onToggleMute={onToggleMute}/>
   {post.caption&&<p className="home-stage-caption">{post.caption}</p>}
   <div className="home-stage-actions">
    <button type="button" onClick={()=>onStep(-1)} disabled={!hasPrevious} aria-label="Previous Moment"><ChevronLeft size={20}/></button>
    <button type="button" onClick={like} disabled={busy} aria-label={post.liked?'Unlike Moment':'Like Moment'} aria-pressed={Boolean(post.liked)}><Heart size={20} fill={post.liked?'currentColor':'none'}/>{post.like_count>0&&<small>{post.like_count}</small>}</button>
    <button type="button" aria-label="Comments" aria-expanded={comments} onClick={()=>{setActive(false);setComments(true);}}><MessageCircle size={20}/></button>
    <Link to={post.author?.username?'/u/'+encodeURIComponent(post.author.username):'/moments?author='+encodeURIComponent(post.user_id)} aria-label={post.author?.username?'View creator profile':'View creator Moments'}><UserRound size={20}/></Link>
    <button type="button" aria-label="Report Moment" onClick={()=>{if(requireUser()){setActive(false);setReport({type:'moment',id});}}}><Flag size={16}/></button>
    <button type="button" onClick={()=>onStep(1)} disabled={!hasNext} aria-label="Next Moment"><ChevronRight size={20}/></button>
   </div>{notice&&<p className="home-stage-feedback" role="status">{notice}</p>}
   {comments&&<Dialog open onOpenChange={open=>{if(!open)setComments(false);}}><DialogContent className="moment-discussion-dialog moment-comments-sheet"><DialogHeader><DialogTitle>Comments</DialogTitle><DialogDescription>Join the conversation on this Moment.</DialogDescription></DialogHeader><Suspense fallback={<p role="status">Loading comments…</p>}><CommentThread post={post} onReport={target=>{setComments(false);setReport(target);}}/></Suspense></DialogContent></Dialog>}
   {report&&<Suspense fallback={<p role="status">Opening report…</p>}><Report target={report} onClose={()=>setReport(null)}/></Suspense>}
  </>}
 </div>;
}
