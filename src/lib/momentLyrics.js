import {findLyricsCatalog} from './lyricsCatalog';

// Reuse the Music Player's approved lyrics source and parser. Only explicit
// source timing is used; plain lyrics never get invented timestamps.
export async function loadMomentLyrics(track,{signal}={}){
 const result=await findLyricsCatalog(track,{signal});
 const lines=Array.isArray(result?.record?.lines)?result.record.lines:[];
 const timed=lines.length&&lines.every(line=>Number.isFinite(Number(line.start_time_ms)))?lines:[];
 return {timed,text:String(result?.text||''),available:Boolean(result?.available)};
}

// Every timed line that starts inside the selected clip, with a small edge
// tolerance so a line on the clip boundary is not dropped.
export function lyricLinesInClip(lines,start,duration){
 if(!Array.isArray(lines)||!lines.length)return [];
 const from=Math.round((Number(start)||0)*1000)-60;
 const to=Math.round(((Number(start)||0)+(Number(duration)||0))*1000)+60;
 return lines.filter(line=>{
  const at=Number(line?.start_time_ms);
  return Number.isFinite(at)&&at>=from&&at<=to;
 });
}