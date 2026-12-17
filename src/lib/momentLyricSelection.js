export const MOMENT_LYRIC_LIMIT=180;
export function momentLyricSelection(lines,startMs,endMs,songDuration){
 const excerpt=lines.map(line=>String(line||'').trim()).filter(Boolean).join('\n');
 if(!excerpt||excerpt.length>MOMENT_LYRIC_LIMIT||excerpt.split('\n').length>4)return null;
 if(!Number.isFinite(startMs)||startMs<0)return {excerpt};
 const limit=Number(songDuration)>0?Number(songDuration):Infinity;
 if(limit<3||startMs/1000>=limit)return {excerpt};
 const start=Math.min(startMs/1000,limit-3);
 const target=Number.isFinite(endMs)&&endMs>startMs?(endMs-startMs)/1000+1:15;
 const duration=Math.min(60,Math.max(3,Math.ceil(target)),Math.floor(limit-start));
 return {excerpt,start,duration};
}
