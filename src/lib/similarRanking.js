import {recordingKey} from './recommendationTaste.js';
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
 const negativeKeys=new Set(catalog.filter(t=>disliked.has(t.id)||skips.has(t.id)).map(recordingKey).filter(Boolean));
 const keys=new Set([...negativeKeys,...[...context,...catalog.filter(t=>excluded.has(t.id))].map(recordingKey).filter(Boolean)]);
 if(seed)keys.add(recordingKey(seed));
 const affinity=new Map(),artistAffinity=new Map(),genreAffinity=new Map(),byId=new Map(catalog.map(t=>[t.id,t]));
 // Inputs are bounded private taste weights, never raw listening history.
 for(const item of (Array.isArray(preferences.smart_queue_affinities)?preferences.smart_queue_affinities:[]).slice(0,60)){
  if(!Array.isArray(item)||typeof item[0]!=='string'||typeof item[1]!=='number'||!Number.isFinite(item[1])||item[1]<=0)continue;
  const [id,value]=item,t=byId.get(id);
  if(!t||disliked.has(id)||skips.has(id)||affinity.has(id)||negativeKeys.has(recordingKey(t)))continue;
  const weight=Math.min(12,value);affinity.set(id,weight);
  const artist=text(t.artist),genre=text(t.genre);
  if(artist)artistAffinity.set(artist,Math.min(12,(artistAffinity.get(artist)||0)+weight));
  if(genre)genreAffinity.set(genre,Math.min(18,(genreAffinity.get(genre)||0)+weight));
 }
 const seeds=context.slice(-5).filter(Boolean);
 const score=t=>{
  const continuity=Math.max(seed?similarity(t,seed):0,...seeds.map(s=>similarity(t,s)*.7),0);
  const learned=Math.min(3,(affinity.get(t.id)||0)*.25)+Math.min(2.4,(artistAffinity.get(text(t.artist))||0)*.2)+Math.min(1.8,(genreAffinity.get(text(t.genre))||0)*.1);
  return continuity+learned+Number(preferredGenres.has(text(t.genre)))*2+Number(favorites.has(t.id))*3+Number(preferredArtists.has(text(t.artist)))*3-Math.min(6,negatives.reduce((n,d)=>n+similarity(t,d)*.3,0))-Number(heard.has(t.id))*3;
 };
 const pool=catalog.filter(t=>t?.id&&!excluded.has(t.id)&&t.id!==seed?.id&&!disliked.has(t.id)&&!skips.has(t.id)&&!keys.has(recordingKey(t))).map(t=>({t,score:score(t)})).sort((a,b)=>b.score-a.score||String(a.t.id).localeCompare(String(b.t.id)));
 const result=[],counts=new Map();let previous='';
 while(result.length<limit&&pool.length){
  let index=pool.findIndex(({t})=>!keys.has(recordingKey(t))&&(counts.get(text(t.artist))||0)<3&&text(t.artist)!==previous);
  if(index<0)index=pool.findIndex(({t})=>!keys.has(recordingKey(t))&&(counts.get(text(t.artist))||0)<3);
  if(index<0)break;
  const {t}=pool.splice(index,1)[0];keys.add(recordingKey(t));previous=text(t.artist);counts.set(previous,(counts.get(previous)||0)+1);result.push(t);
 }
 return result;
}
