import * as Dialog from '@radix-ui/react-dialog';
import {SmilePlus,X,Trash2,Flag,ArrowUpRight,MessageCircle,ListMusic,ChevronLeft} from 'lucide-react';
import EmojiGlobe from '@/components/profile/EmojiGlobe';
import {formatTime} from '@/lib/audio-utils';
const stamp=ms=>formatTime(ms/1000);
export default function SongMomentPopover({open,changeOpen,sliderHost,panelView,panelStyle,placement,track,target,unavailable,busy,nearItems,quick,quickComments,emoji,body,picker,notice,error,readError,reportTarget,reason,loading,loaded,choose,post,setPicker,setKind,setFeedOpen,setBody,setReportTarget,setReason,request,showActivity,back,seekAt,remove,report}){
 return <Dialog.Root open={open} onOpenChange={changeOpen}>
  <Dialog.Portal>
   <Dialog.Overlay className="song-moments-hold-overlay"/>
   <Dialog.Content className="song-moments-sheet song-moments-hold-sheet" data-view={panelView} data-placement={placement} style={panelStyle} onCloseAutoFocus={e=>{e.preventDefault();sliderHost.current?.querySelector('input')?.focus({preventScroll:true});}} onPointerDown={e=>e.stopPropagation()} onTouchStart={e=>e.stopPropagation()}>
    <header className="song-moments-header">
     {panelView!=='reactions'&&<button className="song-moments-icon" type="button" aria-label="Back to reactions" disabled={busy} onClick={back}><ChevronLeft size={20}/></button>}
     <Dialog.Title>{panelView==='activity'?'At ':panelView==='comment'?'Comment at ':panelView==='emoji'?'React at ':''}{target===null?'—':stamp(target)}</Dialog.Title>
     <Dialog.Description className="song-moments-sr">Song Moment on {track.title} by {track.artist}. Visible to people you follow.</Dialog.Description>
     <div className="song-moments-header-actions">
      {panelView==='reactions'&&!unavailable&&<><button className="song-moments-icon" type="button" aria-label="Comment at this time" disabled={busy} onClick={()=>{setKind('comment');setPicker(false);setFeedOpen(false);}}><MessageCircle size={20}/></button><button className="song-moments-icon" type="button" aria-label="Reactions around this time" disabled={busy} onClick={showActivity}><ListMusic size={20}/>{nearItems.length>0&&<i aria-hidden="true"/>}</button></>}
      <Dialog.Close asChild><button className="song-moments-icon" type="button" aria-label="Close song moments"><X size={19}/></button></Dialog.Close>
     </div>
    </header>
    {unavailable?<p role="status" className="song-moments-status">Reactions aren’t available for this song yet.</p>:<>
     {panelView==='reactions'&&<div className="song-moments-reaction-row">
      <div className="song-moments-quick" role="group" aria-label="Quick reactions">{quick.map(x=><button key={x} type="button" aria-pressed={emoji===x} aria-label={`React ${x}`} disabled={busy} onClick={()=>choose(x)}>{x}</button>)}</div>
      <button className="song-moments-icon song-moments-more" type="button" aria-label="Open emoji picker" disabled={busy} onClick={()=>setPicker(true)}><SmilePlus size={22}/></button>
     </div>}
     {panelView==='emoji'&&<div className="song-moments-expanded"><EmojiGlobe label="Choose a reaction" selected={emoji} disabled={busy} allowSkinTone onSelect={choose}/></div>}
     {panelView==='comment'&&<div className="song-moments-expanded">
      <div className="song-moments-comment-chips" role="group" aria-label="Quick comments">{quickComments.map(text=><button key={text} type="button" disabled={busy} aria-pressed={body===text} onClick={()=>{setBody(text);request.current=null;}}>{text}</button>)}</div>
      <textarea rows={2} maxLength={500} aria-label="Comment at this time" placeholder="What does this part make you feel?" value={body} disabled={busy} onChange={e=>{setBody(e.target.value);request.current=null;}}/>
      <p className="song-moments-audience">Visible to people you follow.</p><button className="song-moments-submit" type="button" disabled={busy||target===null||!body.trim()} onClick={()=>post()}>{busy?'Saving…':'Post comment'}</button>
     </div>}
     {panelView==='activity'&&<div className="song-moments-feed" role="region" aria-label="Reactions around this time">
      {loading?<p role="status">Loading activity…</p>:loaded&&nearItems.length===0?<p>No activity at this point yet.</p>:nearItems.map(row=><article key={row.id}><button type="button" className="song-moments-time" aria-label={`Jump to ${stamp(row.timestamp_ms)}`} onClick={()=>{seekAt(row.timestamp_ms/1000);changeOpen(false);}}>{stamp(row.timestamp_ms)} <ArrowUpRight size={12}/></button><div><strong>{row.mine?'You':row.author?.display_name||'PUBLIC listener'}</strong><div>{row.kind==='reaction'?<span className="song-moments-emoji">{row.emoji}</span>:row.body}</div></div>{row.mine?<button className="song-moments-icon" type="button" aria-label={`Remove your ${row.kind} at ${stamp(row.timestamp_ms)}`} disabled={busy} onClick={()=>remove(row)}><Trash2 size={16}/></button>:<button className="song-moments-icon" type="button" aria-label={`Report ${row.kind} at ${stamp(row.timestamp_ms)}`} disabled={busy} onClick={()=>{setReportTarget(row);setReason('Harassment');}}><Flag size={15}/></button>}</article>)}
     </div>}
     {reportTarget&&<div className="song-moments-expanded"><strong>Report this {reportTarget.kind}</strong><label htmlFor="song-moment-reason">Reason</label><select id="song-moment-reason" value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}>{['Harassment','Spam','Privacy concern','Other inappropriate content'].map(value=><option key={value}>{value}</option>)}</select><div className="song-moments-report-actions"><button type="button" disabled={busy} onClick={()=>setReportTarget(null)}>Cancel</button><button type="button" disabled={busy} onClick={report}>Send report</button></div></div>}
     {busy&&panelView!=='comment'&&<p role="status" className="song-moments-status">Saving…</p>}
     {notice&&<p role="status" className="song-moments-status">{notice}</p>}
     {(error||(panelView==='activity'?readError:''))&&<p role="alert" className="song-moments-error">{error||readError}</p>}
    </>}
   </Dialog.Content>
  </Dialog.Portal>
  </Dialog.Root>
}
