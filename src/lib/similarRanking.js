import {recordingKey} from './recommendationTaste.js';
import {buildPublicDNA} from './publicDNA.js';
const text=v=>String(v||'').toLowerCase().trim();
const same=(a,b)=>!!text(a)&&text(a)===text(b);
export function similarity(a,b){
 const am=a?.catalog_metadata||{},bm=b?.catalog_metadata||{};
 const tempo=Number(a?.bpm||am.bpm),other=Number(b?.bpm||bm.bpm);
 return Number(same(a?.artist,b?.artist))*3+Number(same(a?.genre,b?.genre))*5+Number(same(a?.mood||am.mood,b?.mood||bm.mood))*3+(tempo>0&&other>0?Math.max(0,2-Math.abs(tempo-other)/12):0);
}
export function rankSimilar(catalog,seed,{excludeIds=[],limit=15,preferences={},context=[],recent=[]}={}){
 const disliked=new Set(preferences.disliked_track_ids||[]),skips=new Set(preferences.recent_skip_ids||[]),excluded=new Set(excludeIds);
 const favorites=new Set(preferences.favorite_track_ids||[]),preferredArtists=new Set((preferences.favorite_artists||[]).map(text)),preferredGenres=new Set((preferences.genres||[]).map(text));
 const negatives=catalog.filter(t=>disliked.has(t.id)),heard=new Set(recent.map(t=>t.id));
 const dna=buildPublicDNA(catalog,{summary:preferences.smart_queue_affinities,dislikedTrackIds:[...disliked],recentSkipIds:[...skips]});
 const keys=new Set([...dna.deniedRecordings,...[...context,...catalog.filter(t=>excluded.has(t.id))].map(recordingKey).filter(Boolean)]);
 if(seed)keys.add(recordingKey(seed));
 const seeds=context.slice(-5).filter(Boolean);
 const score=t=>{
  const continuity=Math.max(seed?similarity(t,seed):0,...seeds.map(s=>similarity(t,s)*.7),0);
  const learned=dna.score(t);
  return continuity+learned+Number(preferredGenres.has(text(t.genre)))*2+Number(favorites.has(t.id))*3+Number(preferredArtists.has(text(t.artist)))*3-Math.min(6,negatives.reduce((n,d)=>n+similarity(t,d)*.3,0))-Number(heard.has(t.id))*3;
 };
 const pool=catalog.filter(t=>t?.id&&!dna.isExcluded(t)&&!excluded.has(t.id)&&t.id!==seed?.id&&!disliked.has(t.id)&&!skips.has(t.id)&&!keys.has(recordingKey(t))).map(t=>({t,score:score(t)})).sort((a,b)=>b.score-a.score||String(a.t.id).localeCompare(String(b.t.id)));
 const result=[],counts=new Map();let previous='';
 while(result.length<limit&&pool.length){
  let index=pool.findIndex(({t})=>!keys.has(recordingKey(t))&&(counts.get(text(t.artist))||0)<3&&text(t.artist)!==previous);
  if(index<0)index=pool.findIndex(({t})=>!keys.has(recordingKey(t))&&(counts.get(text(t.artist))||0)<3);
  if(index<0)break;
  const {t}=pool.splice(index,1)[0];keys.add(recordingKey(t));previous=text(t.artist);counts.set(previous,(counts.get(previous)||0)+1);result.push(t);
 }
 return result;
}
