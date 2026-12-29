import {ReleaseLoading} from "@/components/ContentSkeleton";
import AutoRecover from "@/components/AutoRecover";
import {useEffect,useRef,useState} from 'react';
import {Link,useLocation,useNavigate,useParams} from 'react-router-dom';
import {useAuth} from '@/lib/AuthContext';
import {useSafety} from '@/context/SafetyContext';
import {getPublishedTracks} from '@/lib/catalogCache';
import {getRecommendationTaste,getUserMusicPreferences} from '@/lib/userGenres';
import {getRecentPlays} from '@/lib/recentPlays';
import {peekRecommendationSessions,mergeListeningSessions} from '@/lib/recommendationSignals';
import {pendingListening} from '@/lib/listeningHistory';
import {readLibraryRows} from '@/lib/libraryRows';
import {base44} from '@/api/base44Client';
import {buildPersonalMixes} from '@/lib/personalMixes';
import {PersonalMixContent} from '@/components/home/MadeForYou';
export default function PersonalMix(){
 const {id}=useParams(),{user}=useAuth(),{blocked}=useSafety(),location=useLocation(),nav=useNavigate();
 const [data,setData]=useState({owner:null,id:null,mix:null,error:false,loading:true,warning:false}),version=useRef(0);
 const snapshot=useRef(location.state),source=useRef(null);
 async function load(fresh=false,tasteOnly=false){
  const request=++version.current,uid=user?.id;if(!uid)return;
  setData(old=>({...old,loading:old.owner!==uid||old.id!==id||!old.mix,error:false}));
  try{
   const existing=tasteOnly&&source.current?.uid===uid?source.current:null;
   const preferencesRead=getRecommendationTaste(uid).catch(()=>getUserMusicPreferences(uid)).then(value=>({value,error:false})).catch(()=>({value:{genres:[],favorite_track_ids:[],favorite_artists:[]},error:true}));
   const [catalog,preferences,library]=await Promise.all([existing?existing.catalog:getPublishedTracks(fresh),preferencesRead,existing?existing.library:readLibraryRows(base44.entities.LibraryItem,{user_id:uid}).then(value=>({value,error:false})).catch(()=>({value:[],error:true}))]);
   if(request!==version.current)return;
   if(tasteOnly&&preferences.error){setData(old=>({...old,warning:true,loading:false}));return;}
   source.current={uid,catalog,library};
   const mixes=buildPersonalMixes(catalog,{uid,recent:getRecentPlays(),sessions:mergeListeningSessions(peekRecommendationSessions(uid),pendingListening(uid)),genres:preferences.value.genres,dislikedTrackIds:preferences.value.disliked_track_ids||[],recentSkipIds:preferences.value.recent_skip_ids||[],favoriteTrackIds:preferences.value.favorite_track_ids,favoriteArtists:preferences.value.favorite_artists,savedIds:new Set(library.value.map(row=>row.track_id))});
   let mix=mixes.find(item=>item.id===id)||null;
   const passed=snapshot.current;
   if(mix&&passed?.owner===uid&&passed.mixId===id&&Array.isArray(passed.trackIds)){
    const map=new Map(catalog.map(t=>[t.id,t])),seen=new Set();
    const tracks=passed.trackIds.slice(0,24).filter(trackId=>typeof trackId==='string'&&!seen.has(trackId)&&seen.add(trackId)).map(trackId=>map.get(trackId)).filter(t=>t?.is_published&&!preferences.value.disliked_track_ids?.includes(t.id)&&!preferences.value.recent_skip_ids?.includes(t.id)&&(t.audio_url||t._private_audio));
    if(tracks.length)mix={...mix,tracks};
   }
   setData({owner:uid,id,mix,error:false,loading:false,warning:preferences.error||library.error});
  }catch{if(request===version.current)setData(old=>({...old,owner:uid,id,error:old.owner!==uid||old.id!==id||!old.mix,warning:true,loading:false}));}
 }
 useEffect(()=>{snapshot.current=location.state;source.current=null;setData({owner:null,id:null,mix:null,error:false,loading:true,warning:false});load();return()=>{version.current++;source.current=null;};},[id,user?.id]);
 useEffect(()=>{
  let timer=0;
  const catalogChanged=()=>{clearTimeout(timer);load();};
  const tasteChanged=event=>{if(event.detail?.uid!==user?.id)return;clearTimeout(timer);timer=setTimeout(()=>{snapshot.current=null;load(false,true);},220);};
  window.addEventListener('catalog:invalidate',catalogChanged);window.addEventListener('preferences:changed',tasteChanged);window.addEventListener('likes:changed',tasteChanged);
  return()=>{clearTimeout(timer);window.removeEventListener('catalog:invalidate',catalogChanged);window.removeEventListener('preferences:changed',tasteChanged);window.removeEventListener('likes:changed',tasteChanged);};
 },[id,user?.id]);
 const back=()=>window.history.state?.idx>0?nav(-1):nav('/');
 if(data.owner!==user?.id||data.id!==id||data.loading)return <ReleaseLoading label="Loading your mix…" backTo="/" backLabel="Home"/>;
 if(data.error)return <div className="py-16 text-center"><p>This mix could not load.</p><AutoRecover scope="PersonalMix.jsx3456" run={()=>load(true)}/><Link className="block mt-4 text-sm underline" to="/">Back to Home</Link></div>;
 if(!data.mix)return <div className="py-16 text-center"><h1 className="text-2xl font-bold">This mix is not ready yet</h1><p className="text-sm text-muted-foreground mt-3">Save or play more music to build this selection.</p><Link className="pm-recovery mt-4" to="/recent">Explore new releases</Link>{data.warning&&<AutoRecover scope="PersonalMix.jsx3930" run={()=>load(true)}/>}<Link className="block mt-5 text-sm underline" to="/">Back to Home</Link></div>;
 const mix={...data.mix,tracks:data.mix.tracks.filter(t=>!blocked.has(t.uploader_id))};
 return <><PersonalMixContent key={user.id+id} mix={mix} uid={user.id} onBack={back}/></>;
}
