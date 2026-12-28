import {useState,useRef,useLayoutEffect} from "react";
import {NOTE_EMOJIS} from "@/lib/noteEmojis";
const recentKey="public:note-recent-emojis";
const catalogValues=new Set(NOTE_EMOJIS.map(row=>row[0]));
function readRecent(){try{const saved=JSON.parse(localStorage.getItem(recentKey)||"[]");return Array.isArray(saved)?saved.filter(value=>catalogValues.has(value)).slice(0,12):[];}catch{return [];}}
// Emoji 17.0. Keep the eight new designs ahead of their variant families.
const latest=["🫪","🫯","🫈","🧑‍🩰","🫍","🛘","🪊","🪎"];
const aliases=["distorted face panic shocked","fight cloud brawl","hairy creature bigfoot yeti sasquatch","ballet dancer ballerina","orca killer whale","landslide avalanche rocks","trombone brass jazz","treasure chest gold loot"];
const byGlyph=new Map(NOTE_EMOJIS.map(row=>[row[0],row]));
const additions=NOTE_EMOJIS.filter(([glyph,label])=>!latest.includes(glyph)&&/[🏻-🏿]/u.test(glyph)&&/ballet dancer|bunny ears|wrestling/i.test(label));
export const newEmojiRows=[...latest.map(g=>byGlyph.get(g)).filter(Boolean),...additions];
export function emojiMatch([glyph,label,category],term){
 if(["new","apple","ios","ios 26.4"].includes(term))return latest.includes(glyph)||(/[🏻-🏿]/u.test(glyph)&&/ballet dancer|bunny ears|wrestling/i.test(label));
 const index=latest.indexOf(glyph);
 const keywords=index<0?"":aliases[index]+" apple new ios";
 return glyph.includes(term)||term.split(/\s+/).every(word=>(label+" "+category+" "+keywords).toLowerCase().includes(word));
}
export function recentRows(){return readRecent().map(g=>byGlyph.get(g)).filter(Boolean)}
export function rememberEmoji(glyph){
 if(!catalogValues.has(glyph))return;
 try{localStorage.setItem(recentKey,JSON.stringify([glyph,...readRecent().filter(g=>g!==glyph)].slice(0,12)))}catch{}
}
const categories=["All emojis","New",...new Set(NOTE_EMOJIS.map(row=>row[2]))];
const tones=["","🏻","🏼","🏽","🏾","🏿"];
const toneNames=["Default","Light","Medium light","Medium","Medium dark","Dark"];
const withoutTone=emoji=>emoji.replace(/[\u{1F3FB}-\u{1F3FF}]/gu,"");
const variants=new Map();
NOTE_EMOJIS.forEach(row=>{const key=withoutTone(row[0]);if(!variants.has(key))variants.set(key,[]);variants.get(key).push(row);});
export default function NoteEmojiPicker({selected,onSelect,disabled=false}) {
 const [query,setQuery]=useState(""),[category,setCategory]=useState("All emojis"),[tone,setTone]=useState(()=>{try{const t=localStorage.getItem("public:note-emoji-tone");return tones.includes(t)?t:"all"}catch{return "all"}});
 const pickerRef=useRef(null);
 useLayoutEffect(()=>{
   const panel=pickerRef.current?.closest(".note-studio-emoji-panel");
   const sheet=panel?.closest(".note-studio-scroll");
   if(!sheet)return;
   const area=sheet.getBoundingClientRect();
   const rect=panel.getBoundingClientRect();
   if(rect.bottom>area.bottom||rect.top<area.top){
     sheet.scrollTop+=rect.top-area.top-8;
   }
 },[]);
 const [recent]=useState(readRecent);
 function choose(value){rememberEmoji(value);onSelect(value);}
 const term=query.trim().toLowerCase();
 const choices=(!term&&category==="New"?newEmojiRows:NOTE_EMOJIS).filter(([emoji,label,group])=>{
  if(term&&!emojiMatch([emoji,label,group],term))return false;
  if(!term&&category!=="All emojis"&&category!=="New"&&group!==category)return false;
  if(tone==="all"||term===emoji)return true;
  const family=variants.get(withoutTone(emoji));
  const preferred=tone&&family.find(([value])=>value.includes(tone));
  return preferred?emoji===preferred[0]:!/[\u{1F3FB}-\u{1F3FF}]/u.test(emoji);
 });
 const quick=[...new Set([selected,...recent,"❤️","😂","🔥","🥹","😍","🎧","✨"])].filter(g=>byGlyph.has(g)).slice(0,12);
 function tile(g,label){
  return <button type="button" disabled={disabled} key={g} title={label} aria-label={label} aria-pressed={selected===g} onClick={()=>choose(g)}>{g}</button>
 }
 return <div ref={pickerRef} className="note-emoji-picker studio-library" role="group" aria-label="Choose a note emoji">
   <div className="emoji-search-row">
    <input type="search" aria-label="Search note emojis" placeholder="Search emojis" value={query} disabled={disabled} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Escape"&&query){e.preventDefault();e.stopPropagation();setQuery("")}}}/>
    <label title="Skin tone"><span aria-hidden="true">{tone==="all"?"🖐️":"🖐"+tone}</span>
     <select aria-label="Skin tone" value={tone} disabled={disabled} onChange={e=>{setTone(e.target.value);try{localStorage.setItem("public:note-emoji-tone",e.target.value)}catch{}}}>
      <option value="all">All skin tones</option>
      {tones.map((v,i)=><option key={v} value={v}>{toneNames[i]}</option>)}
     </select>
    </label>
   </div>
   {!term&&<div className="emoji-rail" role="group" aria-label="Selected, recent and popular emojis">{quick.map(g=>tile(g,byGlyph.get(g)[1]))}</div>}
   {!term&&<div className="emoji-rail emoji-tabs" role="group" aria-label="Emoji category">
    {categories.map(name=><button type="button" key={name} disabled={disabled} aria-pressed={category===name} onClick={e=>{setCategory(name);e.currentTarget.scrollIntoView({inline:"center",block:"nearest"})}}>{name==="All emojis"?"All":name}</button>)}
   </div>}
   <p className="sr-only" role="status">{choices.length} matches</p>
   {choices.length?<EmojiPage key={JSON.stringify([term,category,tone])} rows={choices} tile={tile}/>:<p className="text-sm py-3">No matches. Try another word or skin tone.</p>}
 </div>;
}
function EmojiPage({rows,tile}){
 const [limit,setLimit]=useState(84);
 const more=()=>setLimit(n=>Math.min(rows.length,n+84));
 return <div className="note-emoji-grid" onScroll={e=>{
  const el=e.currentTarget;
  if(limit<rows.length&&el.scrollHeight-el.scrollTop-el.clientHeight<120)more();
 }}>
  {rows.slice(0,limit).map(([g,label])=>tile(g,label))}
  {limit<rows.length&&<button type="button" className="emoji-more" onClick={more}>Show more</button>}
 </div>;
}
