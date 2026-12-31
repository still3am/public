// These facts describe the songs PUBLIC can currently display, not the full
// commercial release. Never turn missing/invalid track data into album facts.
const durationOf=t=>{
 const value=t?.duration_seconds;
 if(typeof value!=="number"&&typeof value!=="string")return null;
 if(typeof value==="string"&&!/^\d+(?:\.\d+)?$/.test(value.trim()))return null;
 const n=Number(value);
 return Number.isFinite(n)&&n>0?n:null;
};
const yearOf=t=>{
 const value=t?.release_year;
 if(typeof value!=="number"&&typeof value!=="string")return null;
 if(typeof value==="string"&&!/^\d{4}$/.test(value.trim()))return null;
 const n=Number(value);
 return Number.isInteger(n)&&n>=1900&&n<=2200?n:null;
};
const genreOf=t=>{
 const label=typeof t?.genre==="string"?t.genre.trim().replace(/\s+/g," "):"";
 return label&&!/^(other|unknown(?: genre)?|n\/a|none)$/i.test(label)?label:null;
};
export function formatAlbumRuntime(seconds){
 if(!Number.isFinite(seconds)||seconds<=0)return "";
 const rounded=Math.max(1,Math.floor(seconds)),hours=Math.floor(rounded/3600),minutes=Math.floor((rounded%3600)/60),remainder=rounded%60;
 if(hours)return hours+" hr"+(minutes?" "+minutes+" min":"");
 if(minutes)return minutes+" min"+(remainder&&minutes<10?" "+remainder+" sec":"");
 return remainder+" sec";
}
export function summarizeAlbumFacts(tracks=[]){
 const unique=[...new Map(tracks.filter(t=>typeof t?.id==="string"&&t.id).map(t=>[t.id,t])).values()];
 const durations=unique.map(durationOf),years=unique.map(yearOf),genres=unique.map(genreOf);
 const known=durations.filter(n=>n!==null),yearSet=new Set(years.filter(y=>y!==null));
 const labels=new Map();for(const g of genres)if(g&&!labels.has(g.toLowerCase()))labels.set(g.toLowerCase(),g);
 const genreList=[...labels.values()].sort((a,b)=>a.localeCompare(b));
 const fullDuration=unique.length>0&&known.length===unique.length;
 return {
  count:unique.length,
  year:unique.length>0&&years.every(y=>y!==null)&&yearSet.size===1?[...yearSet][0]:null,
  genre:unique.length>0&&genres.every(Boolean)&&genreList.length===1?genreList[0]:null,
  genres:genreList,
  runtime:formatAlbumRuntime(known.reduce((total,n)=>total+n,0)),
  fullDuration,
  durationIncomplete:unique.length>0&&!fullDuration
 };
}
