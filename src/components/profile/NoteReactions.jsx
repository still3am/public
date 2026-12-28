import {publishStickers,noteChoice} from "./NoteStickers";
import AutoRecover from "@/components/AutoRecover";
import {useEffect,useRef,useState} from 'react';
import {SmilePlus,Loader2} from 'lucide-react';
import {NOTE_EMOJIS} from '@/lib/noteEmojis';
import {useAuth} from '@/lib/AuthContext';

import * as Sheet from '@radix-ui/react-dialog';
import './note-reel-reactions.css';

import {ReelHeart} from '@/components/moments/ReelActions';

const quick=['❤️','🔥','😂','😍','👏','🥹'];
const arc=['👏','🥹','😂','😍','🥰','🥵','❤️','💯','🔥','😘','😭','🤩','😮','🙌','💜'];
function ReactionArc({selected,disabled,onSelect}){
 const scroller=useRef(null);
 const choices=selected&&!arc.includes(selected)?[...arc.slice(0,6),selected,...arc.slice(6)]:arc;
 useEffect(()=>{
  const el=scroller.current;
  if(!el)return;
  const buttons=Array.from(el.children);
  const index=Math.max(0,choices.indexOf(selected||'❤️'));
  function center(i){const b=buttons[i];el.scrollLeft=b.offsetLeft+(b.offsetWidth-el.clientWidth)/2}
  let frame=0;
  function draw(){
   frame=0;
   const midpoint=el.scrollLeft+el.clientWidth/2;
   for(const b of buttons){
    const x=Math.min(4,Math.abs(b.offsetLeft+b.offsetWidth/2-midpoint)/b.offsetWidth);
    b.style.setProperty('--drop',Math.round(x*x*4)+'px');
    b.style.setProperty('--size',String(Math.max(.71,1-.17*Math.min(1,x)-.05*Math.max(0,x-1))));
   }
  }
  function scroll(){if(!frame)frame=requestAnimationFrame(draw)}
  center(index);draw();
  el.addEventListener('scroll',scroll,{passive:true});
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(scroll):null;
  observer?.observe(el);
  return ()=>{observer?.disconnect();cancelAnimationFrame(frame);el.removeEventListener('scroll',scroll)};
 },[selected]);
 return <div className="pm-emoji-arc" ref={scroller} role="group" aria-label="Swipe for reactions" dir="ltr"
  onKeyDown={e=>{
   if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
   e.preventDefault();
   const next=e.key==='ArrowLeft'?e.target.previousElementSibling:e.target.nextElementSibling;
   next?.focus({preventScroll:true});next?.scrollIntoView({inline:'center',block:'nearest'});
  }}>
  {choices.map(emoji=><button key={emoji} type="button" disabled={disabled} aria-label={'React '+emoji} aria-pressed={selected===emoji} onClick={()=>onSelect(emoji)}><span>{emoji}</span></button>)}
 </div>
}

function AllEmojiArc({selected,disabled,onSelect}){
 const [query,search]=useState("");
 const [at,move]=useState(0);
 const ref=useRef(null);
 const term=query.trim().toLowerCase();
 const rows=term?NOTE_EMOJIS.filter(([emoji,name,group])=>emoji.includes(term)||(name+" "+group).toLowerCase().includes(term)):NOTE_EMOJIS;
 const start=Math.max(0,Math.min(rows.length-1,Math.floor(at))-9);
 const step=56;
 return <>
  <div ref={ref} role="group" aria-label="All reactions" className="pm-emoji-arc pm-all-arc" dir="ltr"
   onScroll={e=>move(e.currentTarget.scrollLeft/step)}
   onKeyDown={e=>{
    if(!["ArrowRight","ArrowLeft"].includes(e.key))return;
    e.preventDefault();
    const i=Number(e.target.dataset.index)+(e.key==="ArrowLeft"?-1:1);
    const next=ref.current.querySelector('[data-index="'+i+'"]');
    if(next){next.focus({preventScroll:true});ref.current.scrollLeft=i*step}
   }}>
   <div className="pm-arc-track" style={{width:Math.max(1,rows.length)*step}}>
    {rows.slice(start,start+21).map(([emoji,name],j)=>{
     const i=start+j,d=Math.min(4,Math.abs(i-at));
     return <button type="button" data-index={i} key={emoji} disabled={disabled} aria-label={name+" "+emoji} aria-pressed={selected===emoji}
       style={{left:i*step,"--drop":Math.round(d*d*4)+"px","--size":Math.max(.71,1-.16*d)}} onClick={()=>onSelect(emoji)}><span>{emoji}</span></button>;
    })}
   </div>
  </div>
  <input className="pm-arc-search" type="search" aria-label="Search all emojis" placeholder="Search emojis" value={query} onChange={e=>{ref.current.scrollLeft=0;move(0);search(e.target.value)}}/>
  {!rows.length&&<span role="status">No matching emojis</span>}
 </>;
}

export default function NoteReactions({profileId,note,canReact,active=true,corner=false,compact=false,reel=false,reactionRequest=0,heartRequest=0,moment=undefined,onMomentReact=undefined}){
 const {user}=useAuth(),key=JSON.stringify([note?.id,note?.expires_at]);
 const [noteData,setData]=useState({counts:[],mine:'',total:0}),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[picker,setPicker]=useState(false);
 const data=moment?.reactions??noteData;
 const [quickOpen,setQuickOpen]=useState(false);
 const trigger=useRef(null),anchor=useRef(null),lastRequest=useRef(0),lastHeart=useRef(0);
 const version=useRef(0),lock=useRef(false),account=useRef(user?.id),alive=useRef(true),activeRef=useRef(active),readAgain=useRef(null);
 account.current=user?.id;activeRef.current=active;
 async function load(retry=true){
  if(moment||!user?.id||!activeRef.current||lock.current)return;
  clearTimeout(readAgain.current);
  const current=++version.current,uid=user.id;setLoading(true);
  try{const result=await noteChoice(uid,profileId,key);if(alive.current&&current===version.current&&account.current===uid){setData(result);publishStickers(uid,profileId,key,result);setError('');}}
  catch(error){
   if(!alive.current||current!==version.current)return;
   const status=Number(error?.response?.status??error?.status);
   setError([404,409].includes(status)?'This Note changed or expired.':status===403||status===401?'Reactions unavailable for this account.':'');
   if(retry&&(status===429||status>=500||!status))readAgain.current=setTimeout(()=>{if(activeRef.current&&document.visibilityState==='visible')load(false);},status===429?6000:1600);
  }
  finally{if(alive.current&&current===version.current)setLoading(false);}
 }
 useEffect(()=>{
  alive.current=true;setData({counts:[],mine:'',total:0});setBusy(false);setLoading(!moment&&active);setError('');setPicker(false);setQuickOpen(false);load();
  const reconnect=()=>{if(activeRef.current)load()};
  window.addEventListener("online",reconnect);
  const timer=active&&!moment?setInterval(()=>{if(document.visibilityState==='visible')load();},30000):null;
  return()=>{window.removeEventListener("online",reconnect);alive.current=false;version.current++;clearInterval(timer);clearTimeout(readAgain.current);};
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
 useEffect(()=>{if(!active){setQuickOpen(false);setPicker(false)}},[active]);
 async function react(emoji,ensure=false){
  if(!canReact||lock.current||!active||ensure&&data.mine===emoji)return;
  const next=ensure?emoji:data.mine===emoji?'':emoji;
  if(moment){setPicker(false);setQuickOpen(false);return onMomentReact?.(next);}
  if(!user?.id)return;
  clearTimeout(readAgain.current);
  const uid=user.id,current=++version.current;lock.current=true;setBusy(true);setError('');
  try{
   const result=await noteChoice(uid,profileId,key,next);
   if(alive.current&&current===version.current&&account.current===uid){setPicker(false);setQuickOpen(false)}
   publishStickers(uid,profileId,key,result);
   if(alive.current&&current===version.current&&account.current===uid)setData(result);
  }catch(e){if(alive.current&&current===version.current)setError((e?.response?.status??e?.status)===402?"Public can’t save reactions right now.":e?.response?.status===409||e?.response?.status===404?'This note changed or expired. Close it and open the latest note.':'Couldn’t save your reaction. Please try again.');}
  finally{lock.current=false;if(alive.current){setBusy(false);if(current===version.current)setLoading(false);else if(activeRef.current)load();}}
 }
 if(corner||reel){
  const reactions=data.counts.slice(0,3).map(({emoji,count})=><span key={emoji} role="img" aria-label={emoji+' '+count}>{emoji}{count>1&&<small>{count}</small>}</span>);
  if(!reel&&!canReact&&!reactions.length&&!error)return null;
  return <div className="note-viewer-corner-reactions" aria-label={moment?"Moment reactions":"Note reactions"} aria-busy={busy||moment?.busy}>
    {!reel&&reactions}
    {reel?<span className="reel-reaction-anchor" ref={anchor}><ReelHeart liked={data.mine==='❤️'} reaction={data.mine} count={!moment&&(data.pending||error&&!data.total)?'–':data.total} disabled={!canReact||!active||busy||moment?.busy} open={quickOpen} onHold={()=>setQuickOpen(true)} onClick={()=>!moment&&error?setQuickOpen(true):react('❤️')}/></span>
      :canReact&&<button ref={trigger} type="button" className="note-viewer-react-trigger" aria-label="React to note" aria-expanded={quickOpen} disabled={!active||busy} onClick={()=>setQuickOpen(true)}><SmilePlus size={18}/></button>}
    {canReact&&<Sheet.Root open={active&&quickOpen} onOpenChange={open=>{setQuickOpen(open);if(!open)setPicker(false)}}>
     <Sheet.Portal>
      <Sheet.Overlay className="pm-emoji-shade"/>
      <Sheet.Content className="pm-emoji-dock" aria-label="Choose a reaction" onOpenAutoFocus={e=>{e.preventDefault();e.currentTarget?.focus?.({preventScroll:true})}}
        onCloseAutoFocus={e=>{e.preventDefault();(reel?anchor.current?.querySelector('button'):trigger.current)?.focus({preventScroll:true})}}
        onEscapeKeyDown={e=>{if(picker){e.preventDefault();setPicker(false)}}}>
       <Sheet.Title className="sr-only">{moment?'Moment reactions':'Note reactions'}</Sheet.Title>
       <Sheet.Description className="sr-only">Swipe through emojis. Tap your current reaction to remove it.</Sheet.Description>
       {error&&<div className="pm-emoji-message" role="alert">{error}</div>}
       {data.pending&&!busy&&<div className="pm-emoji-message" role="status">Only on this device until synced</div>}
       {busy&&<div className="pm-emoji-message" role="status">Saving reaction…</div>}
       <ReactionArc selected={data.mine} disabled={busy||moment?.busy} onSelect={react}/>
       {picker&&<AllEmojiArc selected={data.mine} disabled={busy||moment?.busy} onSelect={react}/>} 
       <div className="pm-emoji-tools">
        <button type="button" aria-expanded={picker} onClick={()=>setPicker(value=>!value)}><SmilePlus size={18}/>{picker?'Quick reactions':'All emojis'}</button>
        <Sheet.Close>Done</Sheet.Close>
       </div>
      </Sheet.Content>
     </Sheet.Portal>
    </Sheet.Root>}
    {data.pending&&<span className="pm-sync-note" role="status">Sync pending</span>}
    {error&&!quickOpen&&<span role="alert" className="pm-emoji-feedback">{error}</span>}
  </div>;
 }
 return <section className="public-note-reactions" aria-label="Note reactions" aria-busy={busy}>
  <div className="public-note-reaction-heading"><strong>Reactions{data.total>0?' · '+data.total:''}</strong>{(loading||busy)&&<Loader2 size={14} className="animate-spin"/>}</div>
  {data.counts.length>0&&<div className="public-note-reaction-counts">{data.counts.map(({emoji,count})=>canReact?<button type="button" key={emoji} disabled={busy||loading} aria-pressed={data.mine===emoji} aria-label={emoji+' · '+count+(data.mine===emoji?' · remove your reaction':' · react')} onClick={()=>react(emoji)}><span>{emoji}</span><small>{count}</small></button>:<span className="public-note-reaction-count" key={emoji}><span>{emoji}</span><small>{count}</small></span>)}</div>}
  {!loading&&!error&&!data.total&&<p className="public-note-reaction-empty">{canReact?'Send a little reaction.':'No reactions yet.'}</p>}
  {canReact&&<div className="public-note-reaction-quick" role="group" aria-label="React to this note">{quick.map(emoji=><button type="button" key={emoji} disabled={busy||loading} aria-label={'React '+emoji} aria-pressed={data.mine===emoji} onClick={()=>react(emoji)}>{emoji}</button>)}<button type="button" disabled={busy||loading} aria-label="More reaction emojis" aria-expanded={picker} onClick={()=>setPicker(value=>!value)}><SmilePlus size={21}/></button></div>}
  {canReact&&picker&&<AllEmojiArc selected={data.mine} disabled={busy} onSelect={react}/>}
  {error&&<p className="public-note-error" role="alert">{error} <AutoRecover scope="NoteReactions.jsx9447" run={load} disabled={busy}/></p>}
 </section>;
}