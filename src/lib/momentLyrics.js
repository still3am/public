import {findLyricsCatalog} from './lyricsCatalog';

// Reuse the Music Player's approved lyrics source and parser. Only explicit
// source timing is used; plain lyrics never get invented timestamps.
export async function loadMomentLyrics(track,{signal}={}){
 const result=await findLyricsCatalog(track,{signal});
 const lines=Array.isArray(result?.record?.lines)?result.record.lines:[];
 const timed=lines.length&&lines.every(line=>Number.isFinite(Number(line.start_time_ms)))?lines:[];
 return {timed,text:String(result?.text||''),available:Boolean(result?.available)};
}

export {lyricLinesInClip} from './momentLyricClip';