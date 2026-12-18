// Every timed line that starts inside the selected clip, with a small edge
// tolerance so a line on the clip boundary is not dropped. No timing is
// invented: only explicit source timestamps are used.
export function lyricLinesInClip(lines,start,duration){
 if(!Array.isArray(lines)||!lines.length)return [];
 const from=Math.round((Number(start)||0)*1000)-60;
 // A line starting at or after the clip end never plays, so it is not kept.
 const to=Math.round(((Number(start)||0)+(Number(duration)||0))*1000);
 return lines.filter(line=>{
  const at=Number(line?.start_time_ms);
  return Number.isFinite(at)&&at>=from&&at<to;
 });
}