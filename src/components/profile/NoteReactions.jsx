import {publishStickers} from "./NoteStickers";
import AutoRecover from "@/components/AutoRecover";
import {useEffect,useRef,useState} from 'react';
import {SmilePlus,Loader2} from 'lucide-react';
import {base44} from '@/api/base44Client';
import {useAuth} from '@/lib/AuthContext';
import {requestPublicNote} from '@/lib/publicNoteActions';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import './note-reel-reactions.css';
import {Popover,PopoverAnchor,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import {ReelHeart} from '@/components/moments/ReelActions';
import NoteEmojiPicker from './NoteEmojiPicker';
const quick=['❤️','🔥','😂','😍','👏','🥹'];
export default function NoteReactions({profileId,note,canReact,active=true,corner=false,compact=false,reel=false,reactionRequest=0,heartRequest=0,moment=undefined,onMomentReact=undefined}){
 const {user}=useAuth(),key=JSON.stringify([note?.id,note?.expires_at]);
 const [noteData,setData]=useState({counts:[],mine:'',total:0}),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[picker,setPicker]=useState(false);
 const data=moment?.reactions??noteData;
 const [quickOpen,setQuickOpen]=useState(false);
 const trigger=useRef(null),openingFull=useRef(false),anchor=useRef(null),lastRequest=useRef(0),lastHeart=useRef(0);
 const version=useRef(0),lock=useRef(false),account=useRef(user?.id),alive=useRef(true),activeRef=useRef(active),readAgain=useRef(null);
 account.current=user?.id;activeRef.current=active;
 async function load(retry=true){
  if(moment||!user?.id||!activeRef.current||lock.current)return;
  clearTimeout(readAgain.current);
  const current=++version.current,uid=user.id;setLoading(true);
  try{const result=await requestPublicNote(base44,'noteReactions',[profileId,key]);if(alive.current&&current===version.current&&account.current===uid){setData(result);publishStickers(uid,profileId,key,result);setError('');}}
  catch(error){
   if(!alive.current||current!==version.current)return;
   const status=Number(error?.response?.status??error?.status);
   setError([404,409].includes(status)?'This Note changed or expired. Reopen it to see the latest.':'Couldn’t load reactions.');
   if(retry&&(status===429||status>=500||!status))readAgain.current=setTimeout(()=>{if(activeRef.current&&document.visibilityState==='visible')load(false);},status===429?6000:1600);
  }
  finally{if(alive.current&&current===version.current)setLoading(false);}
 }
 useEffect(()=>{
  alive.current=true;setData({counts:[],mine:'',total:0});setBusy(false);setLoading(!moment&&active);setError('');setPicker(false);setQuickOpen(false);load();
  const timer=active&&!moment?setInterval(()=>{if(document.visibilityState==='visible')load();},30000):null;
  return()=>{alive.current=false;version.current++;clearInterval(timer);clearTimeout(readAgain.current);};
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[profileId,key,user?.id,active,moment?.id]);
 useEffect(()=>{
  if(!reel||!active||!canReact||!reactionRequest||reactionRequest===lastRequest.current)return;
  lastRequest.current=reactionRequest;setQuickOpen(true);
 },[reel,active,canReact,reactionRequest]);
 useEffect(()=>{
  if(!reel||!heartRequest||heartRequest===lastHeart.current)return;
  lastHeart.current=heartRequest;
  if(active&&canReact&&!busy&&!moment?.busy)void react('❤️',true);
 },[reel,active,canReact,heartRequest]);
 async function react(emoji,ensure=false){
  if(!canReact||lock.current||!active||ensure&&data.mine===emoji)return;
  const next=ensure?emoji:data.mine===emoji?'':emoji;
  if(moment){setPicker(false);setQuickOpen(false);return onMomentReact?.(next);}
  if(!user?.id)return;
  clearTimeout(readAgain.current);
  const uid=user.id,current=++version.current;lock.current=true;setBusy(true);setError('');setPicker(false);setQuickOpen(false);
  try{
   const result=await requestPublicNote(base44,'reactNote',[profileId,key,next]);
   publishStickers(uid,profileId,key,result);
   if(alive.current&&current===version.current&&account.current===uid)setData(result);
  }catch(e){if(alive.current&&current===version.current)setError(e?.response?.status===409||e?.response?.status===404?'This note changed or expired. Close it and open the latest note.':'Couldn’t save your reaction. Please try again.');}
  finally{lock.current=false;if(alive.current){setBusy(false);if(current===version.current)setLoading(false);else if(activeRef.current)load();}}
 }
 if(corner||reel){
  const reactions=data.counts.slice(0,3).map(({emoji,count})=><span key={emoji} role="img" aria-label={emoji+' '+count}>{emoji}{count>1&&<small>{count}</small>}</span>);
  if(!reel&&!canReact&&!reactions.length&&!error)return null;
  return <div className="note-viewer-corner-reactions" aria-label={moment?"Moment reactions":"Note reactions"} aria-busy={busy||moment?.busy}>
    {!reel&&reactions}
    {(canReact&&compact||reel)&&<>
      <Popover open={quickOpen} onOpenChange={setQuickOpen}>
        {reel?<PopoverAnchor asChild><span className="reel-reaction-anchor" ref={anchor}><ReelHeart liked={data.mine==='❤️'} reaction={data.mine} count={!moment&&error&&!data.total?'–':data.total} disabled={!canReact||!active||busy||(!moment&&loading)||moment?.busy} open={quickOpen} onHold={()=>setQuickOpen(true)} onClick={()=>!moment&&error?setQuickOpen(true):react('❤️')}/></span></PopoverAnchor>:<PopoverTrigger asChild><button ref={trigger} type="button" className="note-viewer-react-trigger" aria-label="React to note" disabled={!active||busy||loading}><SmilePlus size={18}/></button></PopoverTrigger>}
        <PopoverContent side="top" align="end" collisionPadding={12} sideOffset={7} aria-label={moment?"Quick Moment reactions":"Quick note reactions"} className={reel?"note-reel-reaction-tray":"note-reel-reaction-tray note-viewer-reaction-tray z-[96]"} onCloseAutoFocus={event=>{if(openingFull.current||reel)event.preventDefault();if(reel&&!openingFull.current)anchor.current?.querySelector('button')?.focus({preventScroll:true});}}>
          {error&&reel?<div className="note-reel-reaction-status" role="status">{error}<button className="underline" type="button" disabled={loading} onClick={()=>load(false)}>{loading?'Loading…':'Retry'}</button></div>:<div className="note-reel-reaction-options">{quick.map(emoji=><button key={emoji} type="button" aria-label={'React '+emoji} aria-pressed={data.mine===emoji} disabled={busy} onClick={()=>react(emoji)}>{emoji}</button>)}
          <button type="button" aria-label="More reaction emojis" onClick={()=>{openingFull.current=true;setQuickOpen(false);setPicker(true);}}><SmilePlus size={18}/></button></div>}
        </PopoverContent>
      </Popover>
      <Dialog open={picker} onOpenChange={open=>{if(!open)setPicker(false);}}>
        <DialogContent className="note-reel-emoji-sheet" onCloseAutoFocus={event=>{event.preventDefault();openingFull.current=false;(reel?anchor.current?.querySelector('button'):trigger.current)?.focus({preventScroll:true});}}>
          <DialogHeader><DialogTitle>{moment?"React to this Moment":"React to this Note"}</DialogTitle><DialogDescription>Choose an emoji. Tap your current reaction again to remove it.</DialogDescription></DialogHeader>
          <NoteEmojiPicker selected={data.mine} disabled={busy} onSelect={react}/>
        </DialogContent>
      </Dialog>
    </>}
    {canReact&&!compact&&<Popover open={picker} onOpenChange={setPicker}>
      <PopoverTrigger asChild><button type="button" className="note-viewer-react-trigger" aria-label="React to note" disabled={busy||loading}><SmilePlus size={18}/></button></PopoverTrigger>
      <PopoverContent side="bottom" align="start" collisionPadding={12} aria-label="Choose a reaction" className="note-viewer-reaction-picker z-[96]">
        <NoteEmojiPicker selected={data.mine} disabled={busy} onSelect={react}/>
      </PopoverContent>
    </Popover>}
    {error&&(reel?<span className="sr-only" role="status">{error} Open reactions to retry.</span>:<AutoRecover scope="NoteReactions.jsx7778" run={()=>load(false)}/>)}
  </div>;
 }
 return <section className="public-note-reactions" aria-label="Note reactions" aria-busy={busy}>
  <div className="public-note-reaction-heading"><strong>Reactions{data.total>0?' · '+data.total:''}</strong>{(loading||busy)&&<Loader2 size={14} className="animate-spin"/>}</div>
  {data.counts.length>0&&<div className="public-note-reaction-counts">{data.counts.map(({emoji,count})=>canReact?<button type="button" key={emoji} disabled={busy||loading} aria-pressed={data.mine===emoji} aria-label={emoji+' · '+count+(data.mine===emoji?' · remove your reaction':' · react')} onClick={()=>react(emoji)}><span>{emoji}</span><small>{count}</small></button>:<span className="public-note-reaction-count" key={emoji}><span>{emoji}</span><small>{count}</small></span>)}</div>}
  {!loading&&!error&&!data.total&&<p className="public-note-reaction-empty">{canReact?'Send a little reaction.':'No reactions yet.'}</p>}
  {canReact&&<div className="public-note-reaction-quick" role="group" aria-label="React to this note">{quick.map(emoji=><button type="button" key={emoji} disabled={busy||loading} aria-label={'React '+emoji} aria-pressed={data.mine===emoji} onClick={()=>react(emoji)}>{emoji}</button>)}<button type="button" disabled={busy||loading} aria-label="More reaction emojis" aria-expanded={picker} onClick={()=>setPicker(value=>!value)}><SmilePlus size={21}/></button></div>}
  {canReact&&picker&&<NoteEmojiPicker selected={data.mine} disabled={busy} onSelect={react}/>}
  {error&&<p className="public-note-error" role="alert">{error} <AutoRecover scope="NoteReactions.jsx9447" run={load} disabled={busy}/></p>}
 </section>;
}