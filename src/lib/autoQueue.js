import {getPublishedTracks} from '@/lib/catalogCache';
import {getRecommendationTaste} from '@/lib/userGenres';
import {getRecentPlays} from '@/lib/recentPlays';
import {rankSimilar} from './similarRanking.js';
export async function buildAutoQueue(seed,excludeIds=[],limit=15,userGenres=[],options={}){
 // Only the local authenticated listener's cached qualified history is used.
 // A paired device's supplied preferences never incorporate this device's history.
 const [preferences,rows]=await Promise.all([options.preferences||getRecommendationTaste(undefined,{includeListening:true}),getPublishedTracks()]);
 const catalog=rows.filter(t=>t?.audio_url||t?._private_audio||t?._offline);
 return rankSimilar(catalog,seed,{excludeIds,limit,context:options.context||[],recent:options.preferences?[]:getRecentPlays(),preferences:{...preferences,genres:preferences.genres?.length?preferences.genres:userGenres}});
}
