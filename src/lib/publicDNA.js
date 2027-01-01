import {recordingKey} from './recommendationTaste.js';
import {queueListeningAffinities} from './recommendationSignals.js';

const key=value=>typeof value==='string'?value.normalize('NFKC').trim().toLowerCase().replace(/[-‐‑–—]+/g,' ').replace(/\s+/g,' '):'';
const strings=values=>new Set((Array.isArray(values)?values:[]).filter(value=>typeof value==='string'&&value));
const eligible=track=>track?.id&&track.is_published!==false&&(!track.approval_status||track.approval_status==='approved')&&track.visibility!=='private'&&track.is_private!==true;
const eraOf=track=>{
 const year=Number(track?.release_year);
 return Number.isInteger(year)&&year>=1900&&year<=new Date().getUTCFullYear()+1?String(Math.floor(year/10)*10):'';
};
const moodOf=track=>key(track?.mood||track?.catalog_metadata?.mood);
const genreOf=track=>{const genre=key(track?.genre);return genre==='other'||genre==='unknown'?'':genre;};
const add=(map,name,weight,cap)=>{if(name)map.set(name,Math.min(cap,(map.get(name)||0)+weight));};

/** PUBLIC DNA is a pure, per-request taste model. It does not write a profile,
 * share activity with other listeners, fetch media, or infer missing metadata.
 * Callers pass only their authorized catalog and account-scoped signals.
 * Each surface retains its editorial ordering and playback guards. */
export function buildPublicDNA(catalog,{sessions=[],summary,dislikedTrackIds=[],recentSkipIds=[],day=Math.floor(Date.now()/86400000)}={}){
 const rows=(Array.isArray(catalog)?catalog:[]).filter(eligible),byId=new Map(rows.map(t=>[t.id,t]));
 const denied=new Set([...strings(dislikedTrackIds),...strings(recentSkipIds)]);
 const deniedRecordings=new Set(rows.filter(t=>denied.has(t.id)).map(recordingKey).filter(Boolean));
 const isExcluded=track=>!eligible(track)||denied.has(track.id)||deniedRecordings.has(recordingKey(track));
 const signals=Array.isArray(summary)?summary:queueListeningAffinities((Array.isArray(sessions)?sessions:[]).filter(row=>byId.has(row?.track_id)&&!isExcluded(byId.get(row.track_id))).map(row=>({...row,duration_seconds:Number(row.duration_seconds)>0?row.duration_seconds:byId.get(row.track_id).duration_seconds})),day);
 const tracks=new Map(),artists=new Map(),genres=new Map(),moods=new Map(),eras=new Map(),recordings=new Map();
 // Different catalog IDs for the same recording do not multiply learned weights.
 for(const item of signals.slice(0,60)){
  if(!Array.isArray(item)||typeof item[0]!=='string'||typeof item[1]!=='number'||!Number.isFinite(item[1])||item[1]<=0)continue;
  const [id,raw]=item,t=byId.get(id),recording=t&&recordingKey(t);
  if(!t||isExcluded(t)||!recording)continue;
  const weight=Math.min(12,raw),old=recordings.get(recording);
  if(!old||old.weight<weight)recordings.set(recording,{t,weight});
 }
 for(const [recording,{t,weight}] of recordings){
  tracks.set(recording,weight);
  add(artists,key(t.artist),weight,12);
  add(genres,genreOf(t),weight,18);
  add(moods,moodOf(t),weight,12);
  add(eras,eraOf(t),weight,12);
 }
 const signalsFor=track=>({track:tracks.get(recordingKey(track))||0,artist:artists.get(key(track?.artist))||0,genre:genres.get(genreOf(track))||0,mood:moods.get(moodOf(track))||0,era:eras.get(eraOf(track))||0});
 // Explicit negative feedback always wins; other page-specific weights are independent.
 const score=(track,weights={track:.25,artist:.2,genre:.1,mood:.1,era:.08})=>{
  if(isExcluded(track)||!eligible(track))return 0;
  const s=signalsFor(track);
  return Object.keys(s).reduce((total,name)=>total+s[name]*(Number.isFinite(weights[name])?Math.max(0,weights[name]):0),0);
 };
 return {score,signalsFor,isExcluded,deniedRecordings,genreWeight:genre=>genres.get(key(genre))||0};
}
