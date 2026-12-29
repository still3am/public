import {useEffect,useRef,useState,useMemo,useId} from "react";
import {newEmojiRows,emojiMatch,recentRows} from "./noteEmojiCatalog";
import {NOTE_EMOJIS} from "@/lib/noteEmojis";
import "./note-reel-reactions.css";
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

export default function EmojiGlobe({selected,disabled=false,onSelect,label='Emoji globe',allowSkinTone=false}){
 const [query,search]=useState("");
 const id=useId();
 const [tone,setTone]=useState(()=>{try{const saved=localStorage.getItem("public:note-emoji-tone");return ["all","","🏻","🏼","🏽","🏾","🏿"].includes(saved)?saved:"all"}catch{return "all"}});
 const [group,setGroup]=useState("");
 const [grid,setGrid]=useState(false);
 const [limit,setLimit]=useState(72);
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
 const filtered=useMemo(()=>allowSkinTone&&tone!=="all"?rows.filter(([glyph])=>tone?glyph.includes(tone)||!/[\u{1F3FB}-\u{1F3FF}]/u.test(glyph):!/[\u{1F3FB}-\u{1F3FF}]/u.test(glyph)):rows,[allowSkinTone,tone,rows]);
 const showGrid=allowSkinTone&&(!!term||grid);
 const points=showGrid?[]:globePoints(position.x,position.y,filtered.length);
 const m=motion.current;
 function paint(){setPosition({x:m.x,y:m.y})}
 function reset(){stop();m.drag=null;m.x=m.y=0;setLimit(72);paint()}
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
  if(disabled||!e.isPrimary||e.button!==0)return;
  const braking=!!m.frame&&Math.hypot(m.vx,m.vy)>.004;
  stop();
  const node=e.currentTarget;
  m.drag={braking,id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp,unit:Math.max(1,node.clientWidth*.2),emoji:e.target.closest("[data-glyph]")?.dataset.glyph};
  try{node.setPointerCapture(e.pointerId)}catch{/* capture can be unavailable during a browser gesture */}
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
  if(e.key==='Enter'||e.key===' '){if(!disabled&&points.length)onSelect(filtered[points[0].index][0]);return}
  m.x=Math.round(m.x)+Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
  m.y=Math.round(m.y)+Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');paint();
 }
 return <div className="pm-globe-wrap">
  {allowSkinTone&&<div className="pm-orb-view-tools">
   <span className="pm-orb-view-label">{term?"Search results":showGrid?"Emoji collection":"Drag to explore"}</span>
   {!term&&<button type="button" aria-label="Grid view" aria-pressed={grid} disabled={disabled} onClick={()=>{reset();setGrid(v=>!v)}}>Grid view</button>}
   {term&&<span role="status" aria-live="polite">{filtered.length} {filtered.length===1?"match":"matches"}</span>}
  </div>}
  <div className="pm-globe" hidden={showGrid} ref={surface} role="listbox" tabIndex={0} aria-label={label+". Swipe or use arrow keys. Enter selects the center emoji."} aria-disabled={!!disabled}
    aria-activedescendant={points.length?id+"-orb-"+points[0].index:undefined}
    onKeyDown={keys} onPointerDown={start} onPointerMove={drag} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onPointerLeave={e=>{if(!e.currentTarget.hasPointerCapture?.(e.pointerId))end(e)}}>
   {points.map(({index,x,y,z})=>{
    const [emoji,name]=filtered[index];
    return <span key={emoji} id={id+"-orb-"+index} role="option" aria-label={name} aria-selected={selected===emoji} aria-posinset={index+1} aria-setsize={filtered.length}
      data-glyph={emoji} onClick={e=>{if(e.detail===0&&!e.nativeEvent.pointerType&&!disabled)onSelect(emoji)}}
      style={{left:(50+x*45)+"%",top:(50+y*45)+"%",zIndex:Math.round(z*100),opacity:Math.min(1,(z-.08)*2.6),transform:"translate(-50%,-50%) scale("+(.19+.81*z)+")"}}>{emoji}</span>
   })}
   {!points.length&&<span role="status">No matches</span>}
  </div>
  {showGrid&&<div className="pm-emoji-results" aria-label={term?"Emoji search results":"Emoji collection"}>
   {filtered.length?<div className="pm-emoji-results-grid">{filtered.slice(0,limit).map(([emoji,name])=><button type="button" key={emoji} aria-label={name} title={name} aria-pressed={selected===emoji} disabled={disabled} onClick={()=>onSelect(emoji)}>{emoji}</button>)}</div>:<p role="status">No matching emojis. Try a different word.</p>}
   {filtered.length>limit&&<button type="button" className="pm-emoji-more" disabled={disabled} onClick={()=>setLimit(v=>v+72)}>Show more emojis <span>{Math.min(limit,filtered.length)} of {filtered.length}</span></button>}
  </div>}
  <div className="pm-orb-categories" role="group" aria-label="Emoji categories">
   {["","New",...(recent.length?["Recent"]:[]),...groups].map(category=><button type="button" key={category} data-new={category==="New"||undefined} aria-pressed={category===group} disabled={disabled} onClick={e=>{
    reset();if(category==="New"&&newEmojiRows.length>=16){m.x=m.y=1;paint()}setGroup(category);search("");
    e.currentTarget.scrollIntoView({block:"nearest",inline:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
   }}>{category||"All"}</button>)}
  </div>
  <div className="pm-orb-search-row">
  <input className="pm-orb-search" type="search" aria-label="Search all emojis" placeholder="Search emojis" disabled={disabled} value={query} onChange={e=>{reset();setGroup("");search(e.target.value)}}/>
  {allowSkinTone&&<select className="pm-orb-tone" aria-label="Skin tone" disabled={disabled} value={tone} onChange={e=>{reset();setTone(e.target.value);try{localStorage.setItem("public:note-emoji-tone",e.target.value)}catch{}}}><option value="all">All tones</option><option value="">Default</option>{["🏻","🏼","🏽","🏾","🏿"].map(v=><option key={v} value={v}>{"✋"+v}</option>)}</select>}
  </div>
 </div>
}

