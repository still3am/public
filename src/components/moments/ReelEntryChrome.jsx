import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import ReelAvatar from './ReelAvatar';

export function ReelByline({ownerId,person,emoji,active,temporary=false,credit,onFollow,following=false,followPending=false,followBusy=false,preview=false,avatarSize=42}){
 const name=person?.display_name||person?.username||person?.full_name||'PUBLIC listener';
 const AuthorTag=preview?'span':Link;
 return <div className="reel-creator">
  <div className="reel-author-details">
   <AuthorTag className="reel-author" {...(!preview?{to:'/profile/'+encodeURIComponent(ownerId)}:{})}>
    <ReelAvatar person={person} emoji={emoji} active={active} size={avatarSize}/>
    <span className="reel-byline"><span className="reel-author-name">{name}</span>{temporary&&<span className="reel-lifetime" aria-label="Visible for 24 hours">24h</span>}</span>
   </AuthorTag>
   <div className="reel-music-credit-slot">{credit}</div>
  </div>
  {onFollow&&<button type="button" className="reel-follow" disabled={followBusy} onClick={onFollow} aria-label={followPending?'Cancel pending follow':following?'Unfollow':'Follow'}>{followBusy?'Saving…':followPending?'Pending · cancel':following?'Following':'Follow'}</button>}
 </div>;
}

export function ReelCaption({text}){
 const caption=useRef(null);
 const [canExpand,setCanExpand]=useState(false),[expanded,setExpanded]=useState(false);
 useEffect(()=>{
  const element=caption.current;
  if(!element||expanded)return;
  const measure=()=>setCanExpand(element.scrollHeight>element.clientHeight+1);
  measure();
  if(typeof ResizeObserver==='undefined')return;
  const observer=new ResizeObserver(measure);
  observer.observe(element);
  return ()=>observer.disconnect();
 },[text,expanded]);
 if(!text)return null;
 return <div className="reel-caption-wrap">
  <p ref={caption} className="reel-caption" data-expanded={expanded} tabIndex={expanded?0:undefined}>{text}</p>
  {canExpand&&<button className="reel-caption-toggle" type="button" aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}>{expanded?'Show less':'Read more'}</button>}
 </div>;
}
