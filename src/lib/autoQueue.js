import {getPublishedTracks} from '@/lib/catalogCache';
import {getRecommendationTaste} from '@/lib/userGenres';
import {getRecentPlays} from '@/lib/recentPlays';
import {rankSimilar} from './similarRanking.js';
export async function buildAutoQueue(seed,excludeIds=[],limit=15,userGenres=[],options={}){
 const preferences=options.preferences||await getRecommendationTaste();
 const catalog=(await getPublishedTracks()).filter(t=>t?.audio_url||t?._private_audio||t?._offline);
 return rankSimilar(catalog,seed,{excludeIds,limit,context:options.context||[],recent:getRecentPlays(),preferences:{...preferences,genres:preferences.genres?.length?preferences.genres:userGenres}});
}
