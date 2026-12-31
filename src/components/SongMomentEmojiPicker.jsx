import {useMemo,useRef,useState,useEffect} from 'react';
import {Search} from 'lucide-react';
import {NOTE_EMOJIS} from '@/lib/noteEmojis';
import {emojiMatch,newEmojiRows,recentRows} from '@/components/profile/noteEmojiCatalog';
const tones=['','🏻','🏼','🏽','🏾','🏿','all'];
const categoryLabel={'Smileys & Emotion':'Faces','People & Body':'People','Animals & Nature':'Nature','Food & Drink':'Food','Travel & Places':'Travel','Activities':'Activity'};
export default function SongMomentEmojiPicker({selected,disabled,onSelect}){
 const [query,setQuery]=useState(''),[category,setCategory]=useState('All'),[tone,setTone]=useState(''),[limit,setLimit]=useState(84);
 const grid=useRef(null);
 const recent=useMemo(()=>recentRows(),[]);
 const groups=useMemo(()=>['All',...(recent.length?['Recent']:[]),'New',...new Set(NOTE_EMOJIS.map(row=>row[2]))],[]);
 const rows=useMemo(()=>{
  const term=query.trim().toLowerCase();
  const source=term?NOTE_EMOJIS:category==='Recent'?recent:category==='New'?newEmojiRows:category==='All'?NOTE_EMOJIS:NOTE_EMOJIS.filter(row=>row[2]===category);
  return source.filter(row=>(!term||emojiMatch(row,term))&&(tone==='all'||!/[\u{1F3FB}-\u{1F3FF}]/u.test(row[0])||!!tone&&row[0].includes(tone)));
 },[query,category,tone,recent]);
 useEffect(()=>{if(grid.current)grid.current.scrollTop=0;setLimit(84);},[query,category,tone]);
 return <div className="song-moment-emoji-picker">
   <div className="song-moment-emoji-tools">
    <label className="song-moment-emoji-search"><Search size={17} aria-hidden="true"/><input type="search" placeholder="Search emojis" aria-label="Search emojis" value={query} disabled={disabled} onChange={e=>{setQuery(e.target.value);setCategory('All');}}/></label>
    <select aria-label="Emoji skin tone" value={tone} disabled={disabled} onChange={e=>setTone(e.target.value)}>{tones.map(t=><option key={t} value={t}>{t==='all'?'All tones':t?'✋'+t:'✋'}</option>)}</select>
   </div>
   {!query.trim()&&<div className="song-moment-emoji-categories" role="group" aria-label="Emoji categories">{groups.map(g=><button type="button" key={g} disabled={disabled} aria-pressed={category===g} aria-label={g} onClick={()=>setCategory(g)}>{categoryLabel[g]||g}</button>)}</div>}
   <div ref={grid} className="song-moment-emoji-scroll" role="region" aria-label="Emoji collection" tabIndex={0}>
    {rows.length?<><div className="song-moment-emoji-grid">{rows.slice(0,limit).map(([glyph,name])=><button key={glyph} type="button" aria-label={name} aria-pressed={selected===glyph} title={name} disabled={disabled} onClick={()=>onSelect(glyph)}>{glyph}</button>)}</div>{rows.length>limit&&<button className="song-moment-emoji-more" type="button" disabled={disabled} onClick={()=>setLimit(n=>n+84)}>More emojis</button>}</>:<p role="status">No matching emojis.</p>}
   </div>
 </div>;
}
