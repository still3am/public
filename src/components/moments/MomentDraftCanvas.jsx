import {useEffect,useRef,useState} from 'react';
import {Heart,MessageCircle,Share2,MoreHorizontal,Music2,Volume2} from 'lucide-react';
import {useAuth} from '@/lib/AuthContext';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import MomentMedia from './MomentMedia';
import {ReelByline,ReelCaption} from './ReelEntryChrome';
import ReelOverlay from './ReelOverlay';
import './moment-share-canvas.css';

// Review and Preview use the exact feed renderer and overlay. The visible
// social controls are a non-interactive representation of the published
// reel; only media playback, caption expansion and review navigation work.
export default function MomentDraftCanvas({draft,active,onActive,motion=true,editorPlay=false,editorPlayHost=null,showCaption=false,fullscreen=false,lifetime='keep'}){
 const {user}=useAuth();
 const [previewPlayHost,setPreviewPlayHost]=useState(null),[width,setWidth]=useState(480);
 const frame=useRef(null);
 const cover=useCoverUrl(showCaption?draft.track?.cover_art_url:'');
 useEffect(()=>{
  const node=frame.current;if(!showCaption||!node)return;
  const measure=()=>setWidth(node.clientWidth||480);measure();
  if(typeof ResizeObserver==='undefined')return;
  const observer=new ResizeObserver(measure);observer.observe(node);return()=>observer.disconnect();
 },[showCaption,fullscreen]);
 const person={...user,moment_badge:user?.friends_family_badge?'friends_family':user?.role==='admin'?'admin':user?.creator_role==='artist'?'artist':user?.creator_role==='uploader'?'uploader':undefined};
 const avatarSize=Math.max(12,Math.min(42,Math.round(width*42/480)));
 const track=draft.track;
 return <div ref={frame} className={'moment-draft-frame'+(fullscreen?' is-preview':' is-share')+(showCaption?' has-feed-chrome':'')} data-format={draft.moment_style} style={showCaption?{'--draft-avatar':avatarSize+'px','--draft-scale':Math.max(.35,Math.min(1,avatarSize/42))}:undefined}>
  <MomentMedia key={draft.id} post={draft} draftPreview draftPlayback active={active} onActive={onActive}
   draftMotion={motion} editorPlay={editorPlay||showCaption} editorPlayHost={showCaption?previewPlayHost:editorPlayHost} card/>
  {showCaption&&<ReelOverlay actionsLabel="Published appearance preview" info={<>
    <ReelByline ownerId={user?.id||''} person={person} active={false} temporary={lifetime==='24h'} preview avatarSize={avatarSize} credit={track&&<div className="reel-music-credit"><Music2 aria-hidden="true"/><span>{[track.artist,track.title].filter(Boolean).join(' · ')}</span></div>}/>
    {String(draft.caption||'').trim()&&<ReelCaption text={draft.caption}/>}
   </>} actions={<>
    <div className="reel-playback-slot" ref={setPreviewPlayHost}/>
    <span aria-hidden="true" className="draft-preview-action"><Volume2/></span>
    <span aria-hidden="true" className="draft-preview-action"><Heart/><small>0</small></span>
    <span aria-hidden="true" className="draft-preview-action"><MessageCircle/></span>
    <span aria-hidden="true" className="draft-preview-action"><Share2/></span>
    <span aria-hidden="true" className="draft-preview-action"><MoreHorizontal/></span>
    {track&&<span className="reel-track-art" aria-hidden="true">{cover?<img src={cover} alt=""/>:<Music2/>}</span>}
   </>}/>}
 </div>;
}
