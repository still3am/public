import {ReleaseLoading} from "@/components/ContentSkeleton";
import AutoRecover from "@/components/AutoRecover";
import {useEffect,useRef,useState,useCallback} from 'react';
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
import {createPersonalMixSession,emptyPersonalMix} from '@/lib/personalMixSession';
import {useUnpublishedSync} from '@/hooks/useUnpublishedSync';
import {appearsInReleaseFeeds} from '@/lib/releaseFeedVisibility';
export default function PersonalMix(){
 const {id}=useParams(),{user}=useAuth(),{blocked}=useSafety(),location=useLocation(),nav=useNavigate();
 const uid=user?.id??null,enabled=!!uid&&!user?.disabled&&!user?.is_blocked;
 const scope=JSON.stringify([uid,id,location.key??null,user?.show_explicit??null,user?.adult_confirmed??null,enabled,[...blocked].sort()]);
 const scopeRef=useRef(scope);scopeRef.current=scope;
 const controller=useRef(null),[view,setView]=useState({scope:null,...emptyPersonalMix()});
 const data=view.scope===scope&&enabled?view:emptyPersonalMix();
 const retry=useCallback(()=>controller.current?.reconnect()??Promise.resolve(false),[]);
 useUnpublishedSync(useCallback(trackId=>controller.current?.remove(trackId),[]));
 useEffect(()=>{
  if(!enabled)return;
  let snapshot=location.state,timer=0;
  const session=createPersonalMixSession({
   isCurrent:()=>scopeRef.current===scope,isAvailable:()=>!document.hidden&&navigator.onLine!==false,
   notify:next=>setView({scope,...next}),
   read:async({fresh,tasteOnly,source,active,filter})=>{
    const preferencesRead=getRecommendationTaste(uid).catch(()=>getUserMusicPreferences(uid)).then(value=>({value,error:false})).catch(()=>({value:{genres:[],favorite_track_ids:[],favorite_artists:[]},error:true}));
    const [rows,preferences,library]=await Promise.all([source?source.catalog:getPublishedTracks(fresh),preferencesRead,source?source.library:readLibraryRows(base44.entities.LibraryItem,{user_id:uid}).then(value=>({value,error:false})).catch(()=>({value:[],error:true}))]);
    if(!active())return null;
    if(tasteOnly&&preferences.error)return {keep:true};
    const catalog=filter(rows).filter(t=>!blocked.has(t.uploader_id));
    const mixes=buildPersonalMixes(catalog,{uid,recent:getRecentPlays(),sessions:mergeListeningSessions(peekRecommendationSessions(uid),pendingListening(uid)),genres:preferences.value.genres,dislikedTrackIds:preferences.value.disliked_track_ids||[],recentSkipIds:preferences.value.recent_skip_ids||[],favoriteTrackIds:preferences.value.favorite_track_ids,favoriteArtists:preferences.value.favorite_artists,savedIds:new Set(library.value.map(row=>row.track_id))});
    let mix=mixes.find(item=>item.id===id)||null;
    const passed=snapshot;
    if(mix&&passed?.owner===uid&&passed.mixId===id&&Array.isArray(passed.trackIds)){
     const map=new Map(catalog.map(t=>[t.id,t])),seen=new Set();
     const tracks=passed.trackIds.slice(0,24).filter(trackId=>typeof trackId==='string'&&!seen.has(trackId)&&seen.add(trackId)).map(trackId=>map.get(trackId)).filter(t=>t?.is_published===true&&t.approval_status==='approved'&&appearsInReleaseFeeds(t)&&!preferences.value.disliked_track_ids?.includes(t.id)&&!preferences.value.recent_skip_ids?.includes(t.id)&&(t.audio_url||t._private_audio));
     if(tracks.length)mix={...mix,tracks};
    }
    return {source:{catalog,library},mix,warning:preferences.error||library.error};
   }
  });
  controller.current=session;void session.load();
  const catalogChanged=()=>{clearTimeout(timer);void session.invalidate();};
  const tasteChanged=event=>{if(event.detail?.uid!==uid)return;clearTimeout(timer);snapshot=null;timer=setTimeout(()=>{void session.load(false,true);},220);};
  const clear=()=>{clearTimeout(timer);snapshot=null;session.clear();};
  const recover=()=>{void session.reconnect();};
  window.addEventListener('catalog:invalidate',catalogChanged);window.addEventListener('preferences:changed',tasteChanged);window.addEventListener('likes:changed',tasteChanged);
  window.addEventListener('account:cleared',clear);window.addEventListener('online',recover);document.addEventListener('visibilitychange',recover);
  return()=>{session.dispose();if(controller.current===session)controller.current=null;clearTimeout(timer);window.removeEventListener('catalog:invalidate',catalogChanged);window.removeEventListener('preferences:changed',tasteChanged);window.removeEventListener('likes:changed',tasteChanged);window.removeEventListener('account:cleared',clear);window.removeEventListener('online',recover);document.removeEventListener('visibilitychange',recover);};
 },[scope,enabled]);
 const back=()=>window.history.state?.idx>0?nav(-1):nav('/');
 if(!enabled||data.loading)return <ReleaseLoading label="Loading your mix…" backTo="/" backLabel="Home"/>;
 if(data.error)return <div className="py-16 text-center"><p>This mix could not load.</p><AutoRecover scope="PersonalMix.jsx3456" run={retry} disabled={!data.recoverable}/><Link className="block mt-4 text-sm underline" to="/">Back to Home</Link></div>;
 if(!data.mix)return <div className="py-16 text-center"><h1 className="text-2xl font-bold">This mix is not ready yet</h1><p className="text-sm text-muted-foreground mt-3">Save or play more music to build this selection.</p><Link className="pm-recovery mt-4" to="/recent">Explore new releases</Link>{data.warning&&<AutoRecover scope="PersonalMix.jsx3930" run={retry} disabled={!data.recoverable}/>}<Link className="block mt-5 text-sm underline" to="/">Back to Home</Link></div>;
 const mix={...data.mix,tracks:data.mix.tracks.filter(t=>!blocked.has(t.uploader_id))};
 return <><PersonalMixContent key={user.id+id} mix={mix} uid={user.id} onBack={back}/></>;
}
