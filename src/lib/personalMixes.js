import {similarity} from './similarRanking.js';
import {listenerAffinity,variedSongs} from './recommendationTaste.js';
import {appearsInReleaseFeeds} from './releaseFeedVisibility.js';
import {mergeListeningSessions} from './recommendationSignals.js';
import {buildPublicDNA} from './publicDNA.js';
const clean=value=>String(value||'').trim().toLowerCase();
const hash=value=>{let n=2166136261;for(const c of String(value))n=Math.imul(n^c.charCodeAt(0),16777619);n=Math.imul(n^(n>>>16),2246822507);return(n^(n>>>13))>>>0;};
const genreMatch=(track,genres)=>genres.some(genre=>clean(track.genre).includes(genre));
export function buildPersonalMixes(catalog,{recent=[],sessions=[],savedIds=new Set(),genres=[],favoriteTrackIds=[],favoriteArtists=[],uid='',dislikedTrackIds=[],recentSkipIds=[],day=Math.floor(Date.now()/86400000)}={}){
 const disliked=new Set(dislikedTrackIds);
 const negatives=(catalog||[]).filter(t=>disliked.has(t.id)).map(t=>({artist:t.artist,genre:t.genre,mood:t.mood,bpm:t.bpm,catalog_metadata:t.catalog_metadata||{}}));
 const dna=buildPublicDNA(catalog,{sessions,dislikedTrackIds,recentSkipIds,day});
 const seen=new Set(),tracks=(catalog||[]).filter(t=>t?.id&&!dna.isExcluded(t)&&t.is_published===true&&appearsInReleaseFeeds(t)&&(t.audio_url||t._private_audio)&&!seen.has(t.id)&&seen.add(t.id));
 const byId=new Map(tracks.map(t=>[t.id,t]));
 const confirmed=mergeListeningSessions(sessions).filter(row=>row.listened_seconds>=5).map(row=>byId.get(row.track_id)).filter(Boolean);
 const played=[...new Map([...recent.map(t=>byId.get(t.id)).filter(Boolean),...confirmed].map(t=>[t.id,t])).values()],heard=new Set(played.map(t=>t.id));
 const favoriteIds=new Set(favoriteTrackIds),seeds=tracks.filter(t=>favoriteIds.has(t.id));
 const preferred=[...new Set([...genres.map(clean),...seeds.map(t=>clean(t.genre)),...played.map(t=>clean(t.genre)),...tracks.filter(t=>savedIds.has(t.id)).map(t=>clean(t.genre))].filter(Boolean))];
 const chosenArtists=favoriteArtists.map(clean);
 const artists=new Set([...seeds,...played,...tracks.filter(t=>savedIds.has(t.id))].map(t=>clean(t.artist)).filter(Boolean));
 const listeningAffinity=listenerAffinity({recent:played,savedIds,favoriteTrackIds,favoriteArtists});
 const learned=t=>dna.score(t,{track:.5,artist:.58,genre:.22,mood:.12,era:.08});
 const affinity=t=>listeningAffinity(t)+learned(t)-Math.min(6,negatives.reduce((n,d)=>n+similarity(t,d)*.3,0))+(genreMatch(t,preferred)?4:0)+(artists.has(clean(t.artist))?3:0)+(chosenArtists.some(name=>clean(t.artist).includes(name))?5:0)+(favoriteIds.has(t.id)?6:0);
 // Score each track once per build, not on every sort comparison. The same
 // track may appear in multiple shelves, so retain its score across those sorts.
 const affinityCache=new Map();
 const cachedAffinity=t=>{if(!affinityCache.has(t.id))affinityCache.set(t.id,affinity(t));return affinityCache.get(t.id);};
 const stable=(list,key)=>list.map(t=>({t,score:cachedAffinity(t),tie:hash(uid+day+key+t.id)}))
  .sort((a,b)=>b.score-a.score||a.tie-b.tie).map(({t})=>t);
 const diverse=list=>variedSongs(list,24,3);
 const mixes=[];
 const add=(id,title,subtitle,palette,list)=>{const chosen=diverse(list);if(chosen.length)mixes.push({id,title,subtitle,palette,tracks:chosen,artists:[...new Set(chosen.map(t=>t.artist||t.uploader_name).filter(Boolean))].slice(0,4).join(', ')});};
 add('fresh',preferred.length?'New Finds':'Fresh on PUBLIC',preferred.length?'New discoveries shaped by your listening and genre picks.':'Start exploring. Your mixes grow with your listening.',['#ff326b','#b4ff46','#3e18ba'],stable(tracks.filter(t=>!heard.has(t.id)&&!savedIds.has(t.id)&&!favoriteIds.has(t.id)),'fresh'));
 add('rotation','Back in the Mix','Recent plays, favorite songs and music you saved.',['#ff1800','#ff7900','#edff00'],[...new Map([...played,...stable(tracks.filter(t=>savedIds.has(t.id)||favoriteIds.has(t.id)),'rotation')].map(t=>[t.id,t])).values()]);
 const essentials=tracks.filter(t=>savedIds.has(t.id));
 add('essentials','Your Essentials','A selection from your saved music.',['#5030ff','#40f5dc','#ed71ff'],stable(essentials,'essentials'));
 const energetic=['dance','electronic','afrobeats','reggaeton','latin','trap','hip-hop','hip hop','funk'];
 add('energy','Turn It Up','An upbeat selection, with your tastes first.',['#eaff36','#00d999','#064c75'],stable(tracks.filter(t=>genreMatch(t,energetic)),'energy'));
 const mellow=['ambient','jazz','classical','r&b','soul','indie','lo-fi','lofi','acoustic'];
 add('chill','Slow Down','Softer genres for a change of pace.',['#000000','#ffffff','#303030'],stable(tracks.filter(t=>genreMatch(t,mellow)),'chill'));
 return mixes;
}
