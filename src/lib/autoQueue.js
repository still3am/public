import {base44} from '@/api/base44Client';
import {getPublishedTracks} from '@/lib/catalogCache';
import {getUserMusicPreferences} from '@/lib/userGenres';
import {getRecentPlays} from '@/lib/recentPlays';
import {rankSimilar} from './similarRanking.js';
export async function buildAutoQueue(seed,excludeIds=[],limit=15,userGenres=[],options={}){
 let preferences=options.preferences||await getUserMusicPreferences();
 if(!options.preferences){const user=await base44.auth.me().catch(()=>null);if(user){
 const page=await base44.entities.Like.filter({user_id:user.id},{limit:200,sort:'-created_date'});
 const likes=Array.isArray(page)?page:page.items;if(!Array.isArray(likes))throw Error('Could not load likes.');
 preferences={...preferences,favorite_track_ids:[...(preferences.favorite_track_ids||[]),...likes.map(row=>row.track_id)]};
 }}
 const catalog=(await getPublishedTracks()).filter(t=>t?.audio_url||t?._private_audio||t?._offline);
 return rankSimilar(catalog,seed,{excludeIds,limit,context:options.context||[],recent:getRecentPlays(),preferences:{...preferences,genres:preferences.genres?.length?preferences.genres:userGenres}});
}
