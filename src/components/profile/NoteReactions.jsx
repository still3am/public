import {publishStickers,noteChoice} from "./NoteStickers";
import AutoRecover from "@/components/AutoRecover";
import {useEffect,useRef,useState,useMemo} from 'react';
import {SmilePlus,Loader2} from 'lucide-react';
import {newEmojiRows,emojiMatch,recentRows,rememberEmoji} from "./NoteEmojiPicker";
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

// Project only the visible hemisphere. Recycle the far side through the catalog.
function globePoints(x,y,count){
 if(!count)return [];
 const points=[];
 // Equal angular distance from the center avoids compressed polar rows.
 for(let r=Math.ceil(y-3.3);r<=y+3.3;r++){
  for(let col=Math.ceil(x-3.3);col<=x+3.3;col++){
   const dx=col-x,dy=r-y,d=Math.hypot(dx,dy);
   if(d>=3.3)continue;
   const angle=d*Math.PI/7,scale=d?Math.sin(angle)/d:0;
   const index=((r*7+col)%count+count)%count;
   points.push({index,x:dx*scale,y:dy*scale,z:Math.cos(angle)});
  }
 }
 points.sort((a,b)=>b.z-a.z);
 const seen=new Set();
 return points.filter(p=>!seen.has(p.index)&&seen.add(p.index));
}

function EmojiGlobe({selected,disabled,onSelect}){
 const [query,search]=useState("");
 const [group,setGroup]=useState("");
 const recent=useMemo(()=>recentRows(),[]);
 const groups=useMemo(()=>Array.from(new Set(NOTE_EMOJIS.map(row=>row[2]))),[]);
 const initial=useMemo(()=>Math.max(0,NOTE_EMOJIS.findIndex(row=>row[0]===selected)),[]);
 const [position,setPosition]=useState({x:initial%7,y:Math.floor(initial/7)});
 const surface=useRef(null),motion=useRef({...position,vx:0,vy:0,frame:0});
 const term=query.trim().toLowerCase();
 const rows=useMemo(()=>{
  if(term)return NOTE_EMOJIS.filter(row=>emojiMatch(row,term));
  if(group==="Recent")return recent;
  if(group==="New"){
   // Lay out the release highlights around the front of the sphere.
   const rows=newEmojiRows.slice();
   if(rows.length>=16){
    const placements=[8,7,9,1,15,0,2,14];
    const extra=rows.slice(8);
    return rows.map((_,i)=>placements.includes(i)?rows[placements.indexOf(i)]:extra.shift());
   }
   return rows;
  }
  return group?NOTE_EMOJIS.filter(row=>row[2]===group):NOTE_EMOJIS;
 },[term,group,recent]);
 const points=globePoints(position.x,position.y,rows.length);
 const m=motion.current;
 function paint(){setPosition({x:m.x,y:m.y})}
 function reset(){stop();m.drag=null;m.x=m.y=0;paint()}
 function stop(){clearTimeout(m.timer);cancelAnimationFrame(m.frame);m.frame=0;m.vx=m.vy=0}
 function settle(){
  cancelAnimationFrame(m.frame);
  if(matchMedia("(prefers-reduced-motion: reduce)").matches){
   m.x=Math.round(m.x);m.y=Math.round(m.y);paint();return;
  }
  let last=performance.now();
  function tick(now){
   const dt=Math.min(40,Math.max(1,now-last));last=now;
   const decay=Math.exp(-dt/176);
   m.vx*=decay;m.vy*=decay;
   if(Math.hypot(m.vx,m.vy)>.0012){
    m.x+=dt*m.vx;m.y+=dt*m.vy;
   }else{
    const dx=Math.round(m.x)-m.x,dy=Math.round(m.y)-m.y;
    if(Math.hypot(dx,dy)<.005){m.x=Math.round(m.x);m.y=Math.round(m.y);stop();paint();return}
    const k=1-Math.exp(-dt/50);m.x+=dx*k;m.y+=dy*k;
   }
   paint();m.frame=requestAnimationFrame(tick);
  }
  m.frame=requestAnimationFrame(tick);
 }
 useEffect(()=>{
  const node=surface.current;
  function wheel(e){
   if(e.ctrlKey||m.drag)return;e.preventDefault();
   stop();
   const unit=e.deltaMode===1?16:e.deltaMode===2?180:1;
   m.x+=Math.max(-3,Math.min(3,e.deltaX*unit/80));
   m.y+=Math.max(-3,Math.min(3,e.deltaY*unit/80));
   paint();clearTimeout(m.timer);m.timer=setTimeout(settle,100);
  }
  node.addEventListener("wheel",wheel,{passive:false});
  return ()=>{node.removeEventListener("wheel",wheel);clearTimeout(m.timer);stop()};
 },[]);
 function start(e){
  if(!e.isPrimary||e.button!==0)return;
  const braking=!!m.frame&&Math.hypot(m.vx,m.vy)>.004;
  stop();
  const node=e.currentTarget;
  m.drag={braking,id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp,unit:Math.max(1,node.clientWidth*.2),emoji:e.target.closest("[data-glyph]")?.dataset.glyph};
  node.setPointerCapture(e.pointerId);
 }
 function drag(e){
  const d=m.drag;if(!d||e.pointerId!==d.id)return;
  const dx=d.x-e.clientX,dy=d.y-e.clientY;
  if(!d.moved&&Math.hypot(dx,dy)<6)return;
  d.moved=true;
  const dt=Math.max(8,e.timeStamp-d.t);
  m.x+=dx/d.unit;m.y+=dy/d.unit;
  const velocity=delta=>Math.max(-.024,Math.min(.024,delta/d.unit/dt));
  m.vx=.35*m.vx+.65*velocity(dx);m.vy=.35*m.vy+.65*velocity(dy);
  d.x=e.clientX;d.y=e.clientY;d.t=e.timeStamp;paint();
 }
 function end(e){
  const d=m.drag;if(!d||d.id!==e.pointerId)return;
  m.drag=null;
  if(e.type==="pointerup"&&!d.braking&&!d.moved&&Math.hypot(d.x-e.clientX,d.y-e.clientY)<6&&d.emoji&&!disabled){onSelect(d.emoji);return}
  if(e.type!=="pointerup"||e.timeStamp-d.t>70)stop();
  settle();
 }
 function keys(e){
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(e.key))return;
  e.preventDefault();clearTimeout(m.timer);stop();
  if(e.key==='Enter'||e.key===' '){if(!disabled&&points.length)onSelect(rows[points[0].index][0]);return}
  m.x=Math.round(m.x)+Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
  m.y=Math.round(m.y)+Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');paint();
 }
 return <div className="pm-globe-wrap">
  <div className="pm-globe" ref={surface} role="listbox" tabIndex={0} aria-label="Emoji globe. Swipe or use arrow keys. Enter selects the center emoji." aria-disabled={!!disabled}
    aria-activedescendant={points.length?"pm-orb-"+points[0].index:undefined}
    onKeyDown={keys} onPointerDown={start} onPointerMove={drag} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
   {points.map(({index,x,y,z})=>{
    const [emoji,name]=rows[index];
    return <span key={emoji} id={"pm-orb-"+index} role="option" aria-label={name} aria-selected={selected===emoji} aria-posinset={index+1} aria-setsize={rows.length}
      data-glyph={emoji} onClick={e=>{if(e.detail===0&&!e.nativeEvent.pointerType&&!disabled)onSelect(emoji)}}
      style={{left:(50+x*45)+"%",top:(50+y*45)+"%",zIndex:Math.round(z*100),opacity:Math.min(1,(z-.08)*2.6),transform:"translate(-50%,-50%) scale("+(.19+.81*z)+")"}}>{emoji}</span>
   })}
   {!points.length&&<span role="status">No matches</span>}
  </div>
  <div className="pm-orb-categories" role="group" aria-label="Emoji categories">
   {["","New",...(recent.length?["Recent"]:[]),...groups].map(category=><button type="button" key={category} data-new={category==="New"||undefined} aria-pressed={category===group} onClick={e=>{
    reset();if(category==="New"&&newEmojiRows.length>=16){m.x=m.y=1;paint()}setGroup(category);search("");
    e.currentTarget.scrollIntoView({block:"nearest",inline:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
   }}>{category||"All"}</button>)}
  </div>
  <input className="pm-orb-search" type="search" aria-label="Search all emojis" placeholder="Search emojis" value={query} onChange={e=>{reset();setGroup("");search(e.target.value)}}/>
 </div>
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
  if(moment){setPicker(false);setQuickOpen(false);const saved=await onMomentReact?.(next);if(next&&saved!==false&&typeof rememberEmoji==="function")rememberEmoji(next);return saved;}
  if(!user?.id)return;
  clearTimeout(readAgain.current);
  const uid=user.id,current=++version.current;lock.current=true;setBusy(true);setError('');
  try{
   const result=await noteChoice(uid,profileId,key,next);
   if(alive.current&&current===version.current&&account.current===uid){setPicker(false);setQuickOpen(false)}
   if(next&&typeof rememberEmoji==="function")rememberEmoji(next);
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
      :canReact&&<button ref={trigger} type="button" className="note-viewer-react-trigger" aria-label="React to note" aria-expanded={quickOpen} disabled={!active||busy} onClick={()=>setQuickOpen(true)}><SmilePlus size={18}/><span className="pm-note-react-label">React</span></button>}
    {canReact&&<Sheet.Root open={active&&quickOpen} onOpenChange={open=>{setQuickOpen(open);if(!open)setPicker(false)}}>
     <Sheet.Portal>
      <Sheet.Overlay className="pm-emoji-shade"/>
      <Sheet.Content className="pm-emoji-dock" data-globe={picker||undefined} aria-label="Choose a reaction" onOpenAutoFocus={e=>{e.preventDefault();e.currentTarget?.focus?.({preventScroll:true})}}
        onCloseAutoFocus={e=>{e.preventDefault();(reel?anchor.current?.querySelector('button'):trigger.current)?.focus({preventScroll:true})}}
        onEscapeKeyDown={e=>{if(picker){e.preventDefault();setPicker(false)}}}>
       <Sheet.Title className="sr-only">{moment?'Moment reactions':'Note reactions'}</Sheet.Title>
       <Sheet.Description className="sr-only">Swipe through emojis. Tap your current reaction to remove it.</Sheet.Description>
       {error&&<div className="pm-emoji-message" role="alert">{error}</div>}
       {data.pending&&!busy&&<div className="pm-orb-pending" role="status">Pending sync · visible only to you</div>}
       {busy&&<div className="pm-emoji-message" role="status">Saving reaction…</div>}
       {!picker&&<ReactionArc selected={data.mine} disabled={busy||moment?.busy} onSelect={react}/>}
       {picker&&<EmojiGlobe selected={data.mine} disabled={busy||moment?.busy} onSelect={react}/>} 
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
  {canReact&&picker&&<EmojiGlobe selected={data.mine} disabled={busy} onSelect={react}/>}
  {error&&<p className="public-note-error" role="alert">{error} <AutoRecover scope="NoteReactions.jsx9447" run={load} disabled={busy}/></p>}
 </section>;
}