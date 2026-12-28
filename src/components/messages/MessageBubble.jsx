import {useEffect,useRef,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {Music2,Disc3,ListMusic,Play,Pause,ExternalLink,MoreHorizontal,Reply,Trash2,Edit3,Flag,Copy,Check,CheckCheck,Image as ImageIcon,FileVideo} from 'lucide-react';
import {Image} from '@/components/ui/image';
import Avatar from '@/components/Avatar';
import {usePlayer} from '@/context/PlayerContext';
import {useSafety} from '@/context/SafetyContext';
import {base44} from '@/api/base44Client';
import {messagesApi,messageError} from '@/lib/messagesApi';
import {messageDate} from '@/lib/messageTime';
import {copyText} from '@/lib/shareLink';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';

const REACTIONS=['❤️','👍','😂','🔥','😢','‼️','❓','👎'];
const ICONS={track:Music2,playlist:ListMusic,album:Disc3,moment:Play};
const formatTime=stamp=>{const d=messageDate(stamp);return Number.isFinite(d.getTime())?d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'';};

function MusicCard({uid,chatId,message,onError}){
 const share=message.share,nav=useNavigate(),p=usePlayer(),{blocked}=useSafety(),[busy,setBusy]=useState(false),[coverFailed,setCoverFailed]=useState(false);
 const Icon=ICONS[share.kind]||Music2,playing=share.kind==='track'&&p.currentTrack?.id===share.ref&&p.isPlaying;
 const open=async(play=false)=>{
  if(busy)return;setBusy(true);
  try{
   const r=await messagesApi('resolve_share',{id:chatId,messageId:message.id},uid);const card=r.share;
   if(!card||card.kind!==share.kind||card.ref!==share.ref)throw Error('This shared item is no longer available.');
   if(play&&card.kind==='track'){
    const track=await base44.entities.Track.get(card.ref);
    if(track?.id!==card.ref||track.is_published!==true||track.approval_status!=='approved'||blocked.has(track.uploader_id))throw Error('This song is no longer available.');
    if(p.currentTrack?.id===track.id){p.togglePlay();}else await p.playTrackAt([track],0);
   }else if(typeof card.route==='string'&&/^\/(?:track|album|playlist|moments)\/[^/]+$/.test(card.route))nav(card.route);
   else throw Error('Shared item unavailable.');
  }catch(e){onError(messageError(e));}finally{setBusy(false);}
 };
 return <div className="pm-shared-card" data-kind={share.kind}>
  <button className="pm-shared-main" onClick={()=>open(false)} disabled={busy} aria-label={'Open '+share.title}>{share.cover&&!coverFailed?<Image src={share.cover} alt="" className="pm-shared-cover" onError={()=>setCoverFailed(true)}/>:<span className="pm-shared-cover pm-cover-placeholder"><Icon size={25}/></span>}<span><small>{share.kind==='track'?'SONG':share.kind.toUpperCase()}</small><strong>{share.title}</strong><em>{share.subtitle}</em></span></button>
  {share.kind==='track'?<button type="button" className="pm-shared-play" disabled={busy} aria-label={(playing?'Pause ':'Play ')+share.title} onClick={()=>open(true)}>{playing?<Pause size={21} fill="currentColor"/>:<Play size={21} fill="currentColor"/>}</button>:<button type="button" className="pm-shared-play" disabled={busy} aria-label={'Open '+share.kind} onClick={()=>open(false)}><ExternalLink size={18}/></button>}
 </div>;
}

export default function MessageBubble({uid,chat,message,previous,next,lastOwn,onReply,onEdit,onDelete,onReact,onReport,onError,readOnly=false}){
 const own=message.sender_id===uid,deleted=message.deleted===true,showAvatar=chat.is_group&&!own&&previous?.sender_id!==message.sender_id;
 const [menu,setMenu]=useState(false),[report,setReport]=useState(false),[reason,setReason]=useState(''),[reporting,setReporting]=useState(false),[media,setMedia]=useState(null),[mediaBusy,setMediaBusy]=useState(false),[actionBusy,setActionBusy]=useState(false);
 const hold=useRef(null),start=useRef(null);
 const clearHold=()=>{clearTimeout(hold.current);start.current=null;};
 useEffect(()=>()=>clearHold(),[]);
 const reactions=Object.entries(message.reactions||{});
 const groups=REACTIONS.map(emoji=>({emoji,count:reactions.filter(([,r])=>r===emoji).length,mine:message.reactions?.[uid]===emoji})).filter(g=>g.count);
 const action=async(fn)=>{if(actionBusy)return;setActionBusy(true);try{await fn();setMenu(false);}catch(e){onError(messageError(e));}finally{setActionBusy(false);}};
 const openMedia=async()=>{if(mediaBusy)return;setMediaBusy(true);try{const r=await messagesApi('open_media',{id:chat.id,messageId:message.id},uid);if(!r.url||!r.url.startsWith('https://'))throw Error('Attachment unavailable.');setMedia(r);}catch(e){onError(messageError(e));}finally{setMediaBusy(false);}};
 const reportNow=async()=>{if(reporting||reason.trim().length<3)return;setReporting(true);try{await onReport(message,reason.trim());setReport(false);setReason('');}catch(e){onError(messageError(e));}finally{setReporting(false);}};
 const nextSame=next?.sender_id===message.sender_id&&!next?.deleted;
 const receipt=own&&!deleted&&lastOwn===message.id?(chat.is_self?'Saved':chat.is_group?(message.seen_count?'Seen by '+message.seen_count:'Sent'):(message.read?'Seen':'Sent')):'';
 return <div className="pm-message-run" data-own={own} data-same-previous={previous?.sender_id===message.sender_id} data-same-next={nextSame}>
  {chat.is_group&&!own&&<span className="pm-message-avatar-slot">{showAvatar&&<Avatar user={message.sender} size={29}/>}</span>}
  <div className="pm-message-bubble-stack">
   {showAvatar&&<small className="pm-message-sender">{message.sender?.display_name||'PUBLIC listener'}</small>}
   <div className="pm-message-bubble-line">
    {own&&!deleted&&!readOnly&&<button className="pm-bubble-more" type="button" aria-label="Message actions" aria-expanded={menu} onClick={()=>setMenu(v=>!v)}><MoreHorizontal size={19}/></button>}
    <div className="pm-message-bubble" data-own={own} data-deleted={deleted}
     onContextMenu={e=>{if(!deleted&&!readOnly){e.preventDefault();setMenu(v=>!v);}}}
     onPointerDown={e=>{if(readOnly||deleted||e.pointerType==='mouse'||e.target.closest('button,a'))return;start.current={x:e.clientX,y:e.clientY};hold.current=setTimeout(()=>{setMenu(true);start.current=null;},480);}}
     onPointerMove={e=>{if(start.current&&Math.hypot(e.clientX-start.current.x,e.clientY-start.current.y)>10)clearHold();}} onPointerUp={clearHold} onPointerCancel={clearHold} onPointerLeave={clearHold}
     onDoubleClick={e=>{if(!readOnly&&!deleted&&!e.target.closest('button,a')&&chat.dm_status==='accepted')void action(()=>onReact(message,message.reactions?.[uid]==='❤️'?'':'❤️'));}}>
     {deleted?<em>Message removed</em>:<>
      {message.quote&&<div className="pm-message-quote"><Reply size={13}/><span><strong>{message.quote.sender_name||'Reply'}</strong><small>{message.quote.text}</small></span></div>}
      {message.share&&<MusicCard uid={uid} chatId={chat.id} message={message} onError={onError}/>}
      {message.legacy_attachment&&<button type="button" className="pm-shared-card pm-media-card" disabled={mediaBusy} onClick={openMedia}>{message.legacy_attachment==='video'?<FileVideo size={24}/>:<ImageIcon size={24}/>}<span><strong>{message.legacy_attachment==='video'?'Private video':'Private photo'}</strong><small>{mediaBusy?'Opening…':'Tap to open'}</small></span></button>}
      {message.text&&<div className="pm-message-text">{message.text}</div>}
     </>}
    </div>
    {!own&&!deleted&&!readOnly&&<button className="pm-bubble-more" type="button" aria-label="Message actions" aria-expanded={menu} onClick={()=>setMenu(v=>!v)}><MoreHorizontal size={19}/></button>}
   </div>
   {groups.length>0&&!deleted&&!readOnly&&<div className="pm-reaction-badges">{groups.map(g=><button key={g.emoji} type="button" data-mine={g.mine} onClick={()=>action(()=>onReact(message,g.mine?'':g.emoji))} aria-label={g.count+' '+g.emoji+' reactions'}>{g.emoji}{g.count>1&&<small>{g.count}</small>}</button>)}</div>}
   {(!nextSame||receipt||message.edited)&&<div className="pm-message-meta">{formatTime(message.created_date)}{message.edited&&!deleted?' · Edited':''}{receipt&&<span>{receipt.startsWith('Seen')?<CheckCheck size={13}/>:<Check size={13}/>} {receipt}</span>}</div>}
   {menu&&!deleted&&!readOnly&&<div className="pm-message-actions" role="group" aria-label="Message actions">
    {chat.dm_status==='accepted'&&<div className="pm-message-reaction-picker" role="group" aria-label="React to message">{REACTIONS.map(e=><button key={e} type="button" disabled={actionBusy} data-selected={message.reactions?.[uid]===e} onClick={()=>action(()=>onReact(message,message.reactions?.[uid]===e?'':e))}>{e}</button>)}</div>}
    <div className="pm-message-action-items">
     {chat.dm_status==='accepted'&&<button type="button" onClick={()=>{onReply(message);setMenu(false);}}><Reply size={16}/>Reply</button>}
     {message.text&&<button type="button" onClick={()=>action(()=>copyText(message.text))}><Copy size={16}/>Copy</button>}
     {own&&chat.dm_status==='accepted'&&message.text&&<button type="button" onClick={()=>{onEdit(message);setMenu(false);}}><Edit3 size={16}/>Edit</button>}
     {own&&<button type="button" className="pm-danger" onClick={()=>{if(window.confirm('Remove this message for everyone?'))void action(()=>onDelete(message));}}><Trash2 size={16}/>Unsend</button>}
     {!own&&<button type="button" className="pm-danger" onClick={()=>{setReport(true);setMenu(false);}}><Flag size={16}/>Report</button>}
    </div>
   </div>}
  </div>
  <Dialog open={report} onOpenChange={v=>{if(!reporting)setReport(v);}}><DialogContent className="public-message-dialog"><DialogHeader><DialogTitle>Report message</DialogTitle><DialogDescription>Only this message and your reason will be shared with PUBLIC moderators, not the entire conversation.</DialogDescription></DialogHeader><textarea aria-label="Reason for reporting" rows={4} maxLength={1500} value={reason} onChange={e=>setReason(e.target.value)} className="pm-report-field" placeholder="What happened?"/><button className="pm-message-primary" disabled={reporting||reason.trim().length<3} onClick={reportNow}>{reporting?'Reporting…':'Send report'}</button></DialogContent></Dialog>
  <Dialog open={!!media} onOpenChange={v=>{if(!v)setMedia(null);}}><DialogContent className="public-message-dialog"><DialogHeader><DialogTitle>Private attachment</DialogTitle><DialogDescription>Shared with this conversation.</DialogDescription></DialogHeader>{media?.type==='video'?<video controls playsInline src={media.url} className="pm-message-media-view"/>:media?.url?<Image src={media.url} alt="Shared photo" fittingType="fit" className="pm-message-media-view"/>:null}</DialogContent></Dialog>
 </div>;
}
