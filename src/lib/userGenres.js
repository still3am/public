import {serializePreferenceWrite} from "./preferenceFeedback.js";
import {createLikeSignalCache,peekRecommendationSessions,queueListeningAffinities} from "./recommendationSignals.js";
import {withReadTimeout} from "@/lib/readTimeout";
import {base44} from "@/api/base44Client";
import {GENRES} from "@/lib/audio-utils";
let cache=null,owner=null,generation=0,revision=0;
const likeSignals=createLikeSignalCache();
const rows=page=>{if(Array.isArray(page))return page;if(Array.isArray(page?.items))return page.items;throw Error("Music preferences could not load. Please retry.");};
const normalized=record=>({player_tip_ids:[...new Set((Array.isArray(record?.player_tip_ids)?record.player_tip_ids:[]).filter(id=>["expand","heart","tools","collapse","volume","song-menu","navigation","relocate","switch-profile"].includes(id)))],recommend_less_explained:record?.recommend_less_explained===true,flow_enabled:record?.flow_enabled!==false,disliked_track_ids:[...new Set((record?.disliked_track_ids||[]).filter(id=>typeof id==="string"))],recent_skip_ids:[...new Set((record?.recent_skip_ids||[]).filter(id=>typeof id==="string"))].slice(0,30),autoplay_enabled:record?.autoplay_enabled!==false,genres:[...new Set((Array.isArray(record?.genres)?record.genres:[]).filter(g=>GENRES.includes(g)))],favorite_track_ids:[...new Set((Array.isArray(record?.favorite_track_ids)?record.favorite_track_ids:[]).filter(id=>typeof id==="string"))].slice(0,8),favorite_artists:[...new Set((Array.isArray(record?.favorite_artists)?record.favorite_artists:[]).filter(name=>typeof name==="string"&&name.trim()).map(name=>name.trim()))].slice(0,5)});
export async function getUserMusicPreferences(userId){
 const uid=userId||(await base44.auth.me().catch(error=>{if((error?.status??error?.response?.status)===401)return null;throw error;}))?.id;
 if(!uid)return normalized(null);
 if(cache&&owner===uid)return cache;
 const request=generation,startedRevision=revision;
 const records=rows(await withReadTimeout(base44.entities.UserGenre.filter({user_id:uid},"-created_date",1)));
 if(request!==generation)throw Error("Account changed. Please retry.");
 if(startedRevision!==revision&&owner===uid&&cache)return cache;
 owner=uid;cache=normalized(records[0]);return cache;
}
export async function getUserGenres(userId){return (await getUserMusicPreferences(userId)).genres;}
export function clearUserGenresCache(){generation++;cache=null;owner=null;}
window.addEventListener("account:cleared",()=>{clearUserGenresCache();likeSignals.clear();});
window.addEventListener("likes:changed",event=>{const d=event.detail;likeSignals.patch(d?.uid,d?.trackId,d?.liked);});
async function writePreferences(patch,userId){
 if(!userId)throw Error("Sign in to save preferences");
 const request=generation,current=await base44.auth.me();
 if(current?.id!==userId)throw Error("Account changed. Please retry.");
 const existing=rows(await base44.entities.UserGenre.filter({user_id:userId},"-created_date",1))[0];
 if(request!==generation||(await base44.auth.me())?.id!==userId)throw Error("Account changed. Please retry.");
 const clean=normalized({...existing,...(typeof patch==="function"?patch(normalized(existing)):patch)});
 const saved=existing?await base44.entities.UserGenre.update(existing.id,clean):await base44.entities.UserGenre.create({user_id:userId,...clean});
 if(request!==generation||!saved?.id||(await base44.auth.me())?.id!==userId||JSON.stringify(normalized(saved))!==JSON.stringify(clean))throw Error("Preferences were not confirmed. Please retry.");
 revision++;owner=userId;cache=clean;
 window.dispatchEvent(new CustomEvent("preferences:changed",{detail:{uid:userId}}));
 return clean;
}
export async function saveUserGenres(genres,userId){return saveUserMusicPreferences({genres},userId);}
export async function hasUserGenres(){return (await getUserGenres()).length>0;}

export function saveUserMusicPreferences(patch,userId){
 return serializePreferenceWrite(()=>writePreferences(patch,userId));
}
export function setDisliked(uid,id,value){return saveUserMusicPreferences(old=>({disliked_track_ids:value?[...new Set([...old.disliked_track_ids,id])]:old.disliked_track_ids.filter(x=>x!==id)}),uid);}
export function rememberSkip(uid,id){if(!uid||!id)return Promise.resolve();return saveUserMusicPreferences(old=>({recent_skip_ids:[id,...old.recent_skip_ids.filter(x=>x!==id)].slice(0,30)}),uid);}

window.addEventListener('recommendation:changed',event=>{clearUserGenresCache();window.dispatchEvent(new CustomEvent('preferences:changed',{detail:event.detail}));});

export async function getRecommendationTaste(uid,{includeListening=false}={}){
 const user=await base44.auth.me().catch(error=>{if((error?.status??error?.response?.status)===401)return null;throw error;});
 if(uid&&user?.id!==uid)throw Error('Account changed. Try again.');
 const preferences=await getUserMusicPreferences(user?.id);
 if(!user)return preferences;
 let likes=[];
 try{likes=await likeSignals.read(user.id,async()=>rows(await withReadTimeout(base44.entities.Like.filter({user_id:user.id},{limit:200,sort:'-created_date'}),8000)).map(row=>row.track_id));}
 catch{/* Keep explicit account taste usable when the optional Like read fails. */}
 if((await base44.auth.me())?.id!==user.id)throw Error('Account changed. Try again.');
 return {...preferences,liked_track_ids:likes,favorite_track_ids:[...new Set([...preferences.favorite_track_ids,...likes])],...(includeListening?{smart_queue_affinities:queueListeningAffinities(peekRecommendationSessions(user.id))}:{})};
}
