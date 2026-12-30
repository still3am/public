import {base44} from '@/api/base44Client';
import {publicTrack} from '@/lib/tvProtocol';
import {makeRecentTracker} from '@/lib/recentPlays';
import {getRecommendationTaste,rememberSkip} from '@/lib/userGenres';
import usePlaybackAppearance from '@/hooks/usePlaybackAppearance';
import {tvSessionId,captureTVPairing,pendingTVPairing,clearTVPairing,clearTVPairingURL,pairingAttempt,resetPairingAttempts,TV_CONNECT_TIMEOUT,TV_CONFIRM_TIMEOUT,armTVPairingDeadline,clearTVPairingDeadline,checkTVPairingDeadline,matchingTVPin,readTVTransport,watchTVTransport,tvTransportFailure} from '@/lib/tvPairing';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useAuth} from '@/lib/AuthContext';
import {TV_PREFIX,TV_VERSION,TV_LEASE,TV_RECONNECT,digits,validState,remoteClock,replacePayload,applyQueueEdit,playerSnapshot,mergeRemoteQueue,clamp} from '@/lib/tvProtocol';

let initialPair=null,initialError='';
try{initialPair=captureTVPairing();}catch(error){initialError=error.message;}
export default function useTVController(local){
 const {user,isLoadingAuth}=useAuth();
 const appearance=usePlaybackAppearance();
 const appearanceRef=useRef(appearance);appearanceRef.current=appearance;
 const pending=useRef(initialPair||pendingTVPairing());
 const localRef=useRef(local);localRef.current=local;
 const [code,setCode]=useState(pending.current?.code||''),[session,setSession]=useState(null),[message,setMessage]=useState(initialError),[connecting,setConnecting]=useState(false);
 const live=useRef(null),snapshot=useRef(null),seq=useRef(0),lastSeen=useRef(0),facadeRef=useRef(null),disconnectWait=useRef(null);
 const presentation=useRef({lyrics:false,flow:true,motion:'flow',speed:.85,theme:null});
 const [,paint]=useState(0);
 const update=useCallback(s=>{
   const old=snapshot.current,at=performance.now();
   const same=old?.currentIndex===s.currentIndex&&old?.queue[old.currentIndex]?.id===s.queue[s.currentIndex]?.id;
   if(same&&s.loading&&old.position>0)s={...s,position:old.position};
   if(same&&old.isPlaying&&s.isPlaying&&old.timeline===s.timeline&&Math.abs(remoteClock(old,at)-s.position)<.8)s={...s,position:Math.max(s.position,remoteClock(old,at))};
   snapshot.current={...s,receivedAt:at};setSession(snapshot.current);
 },[]);
 const notice=message=>{setMessage(message);window.dispatchEvent(new CustomEvent('player:device',{detail:message}));};
 const send=useCallback((cmd,value)=>{
   const connection=live.current?.connection;
   if(!connection?.open||live.current?.reconnecting){setMessage('Reconnecting to Public TV…');return false;}
   try{
     const next=seq.current+1;connection.send({type:'command',v:TV_VERSION,seq:next,cmd,value});
     seq.current=next;if(cmd==='replace')live.current.sentIds=new Set(value.ids);return true;
   }catch{setMessage('Reconnecting to Public TV…');try{connection.close();}catch{}return false;}
 },[]);
 const bridge=useRef(null);
 if(!bridge.current)bridge.current=Object.fromEntries(['resumePlayback','pausePlayback','prev','next','seek','skipBy'].map(name=>[name,(...args)=>facadeRef.current?.[name]?.(...args)]));
 function theme(){const style=getComputedStyle(document.querySelector('.public-app')||document.documentElement);return Object.fromEntries(['background','foreground','card','muted','muted-foreground','border','ring'].map(key=>[key,style.getPropertyValue('--'+key).trim()]));}
 const finish=useCallback((state,autoplay=false)=>{
   const old=live.current;live.current=null;old?.stopTransport?.();clearTVPairingDeadline(old);clearTimeout(old?.retry);try{old?.peer?.destroy();}catch{}
   localRef.current.setExternalPlayback(null);
   if(state)localRef.current.restoreSession(state,autoplay);
   snapshot.current=null;setSession(null);setConnecting(false);seq.current=0;
 },[]);
 const disconnect=useCallback(async(autoplay=false)=>{
   const state=snapshot.current;if(!state){finish(null);return;}
   notice('Switching playback to this device…');
   if(live.current)live.current.releasing=true;
   // Wait for the receiver to acknowledge silence. If the channel is gone,
   // its heartbeat lease expires before local audio is allowed to start.
   let timer;
   const released=await new Promise(resolve=>{
     disconnectWait.current=resolve;
     timer=setTimeout(()=>resolve(null),TV_LEASE+500);
     send('release');
   });
   clearTimeout(timer);disconnectWait.current=null;
   finish(released||{...state,isPlaying:false},autoplay);
   notice(autoplay?'Playing on this device':'TV disconnected. Playback is paused.');
 },[finish,send]);
 async function connect(){
   if(!/^\d{6}$/.test(code)){notice('Enter the six-digit TV code.');return;}
   if(live.current||connecting)return;
   const wait=pairingAttempt();if(wait){notice('Too many attempts. Try again in '+wait+' seconds.');return;}
   if(pending.current?.code===code&&pending.current.expires<=Date.now()){clearTVPairing();clearTVPairingURL();initialPair=null;pending.current=null;notice('This TV code has expired. Use the new code on your TV.');return;}

   setConnecting(true);notice('Connecting to Public TV…');
   const owner={trackRecent:makeRecentTracker(),token:tvSessionId(),peer:null,connection:null,reconnecting:false,started:Date.now(),retry:null,timeout:null,user:user?.id??null,pin:null,confirmedPin:false,stage:'signal'};
   live.current=owner;
   // Start the network deadline before loading PeerJS. A stalled import or
   // relay must never trap the Connect sheet in a disabled loading state.
   const initialDeadline=(delay,message)=>armTVPairingDeadline(owner,delay,()=>{if(live.current===owner&&!snapshot.current){const text=typeof message==='function'?message():message;finish(null);notice(text);}});
   const expired=()=>!snapshot.current&&checkTVPairingDeadline(owner);
   function transportFailure(error){
     const latest=readTVTransport(owner.connection),observed={...owner.transport};
     for(const [field,value] of Object.entries(latest))if(value!=='unknown'&&(value!=='closed'||!observed[field]))observed[field]=value;
     const failure=tvTransportFailure(owner.stage,observed,error);
     // Only fixed, allowlisted states. No address, code, token or peer identifiers.
     console.info('[PUBLIC TV] pairing outcome',JSON.stringify({kind:failure.kind,...failure.state}));
     return failure.message;
   }
   initialDeadline(TV_CONNECT_TIMEOUT,()=>transportFailure());
   function retry(error){
     if(live.current!==owner||expired())return;
     if(!snapshot.current){const message=transportFailure(error);finish(null);notice(message);return;}
     owner.reconnecting=true;update({...snapshot.current,isPlaying:false});notice('Reconnecting to Public TV…');
     owner.lostAt??=Date.now();
     if(Date.now()-owner.lostAt>TV_RECONNECT){finish({...snapshot.current,isPlaying:false},false);setCode('');notice('TV session expired. Scan the current TV code to reconnect.');return;}
     clearTimeout(owner.retry);owner.retry=setTimeout(open,2000);
   }
   function open(){
     if(live.current!==owner||expired())return;
     if(!owner.peer)return;
     if(owner.peer.disconnected){try{owner.peer.reconnect();}catch{};owner.retry=setTimeout(open,2000);return;}
     if(!snapshot.current){owner.stage='channel';setMessage('Opening the TV connection…');}
     let connection;try{connection=owner.peer.connect(TV_PREFIX+code,{reliable:true});}catch(error){retry(error);return;}
     owner.stopTransport?.();
     owner.connection=connection;owner.transport=readTVTransport(connection);
     owner.stopTransport=watchTVTransport(connection,state=>{if(live.current===owner&&owner.connection===connection){for(const [field,value] of Object.entries(state))if(value!=='unknown'&&(value!=='closed'||!owner.transport[field]||owner.transport[field]==='unknown'))owner.transport[field]=value;}});
     connection.on('open',()=>{
       if(live.current!==owner||owner.connection!==connection||owner.releasing||expired())return;
       if(!snapshot.current){owner.stage='hello';setMessage('Waiting for your TV to respond…');}
       owner.pin=digits(4);owner.confirmedPin=false;
       try{connection.send({type:'hello',v:TV_VERSION,pin:owner.pin,token:owner.token,session:pending.current?.code===code?pending.current.session:undefined});}catch(error){retry(error);}
     });
     connection.on('error',error=>{if(owner.connection===connection)retry(error);});
     connection.on('close',()=>{if(owner.connection===connection&&!owner.releasing)retry();});
     connection.on('data',data=>{
       if(live.current!==owner||owner.connection!==connection||expired())return;
       if(data?.type==='resolve-track'){
         const allowed=owner.sentIds?.has(data.id);
         if(owner.releasing||!snapshot.current||typeof data.id!=='string'||!allowed||typeof data.requestId!=='string'||data.requestId.length>100)return;
         void base44.entities.Track.get(data.id).then(track=>{
           if(live.current!==owner||owner.connection!==connection||owner.releasing||!owner.sentIds?.has(data.id))return;
           if(!track.is_published&&track.uploader_id!==user?.id)throw Error('Private file unavailable');
           connection.send({type:'resolved-track',requestId:data.requestId,track:{...publicTrack(track),audio_url:track.audio_url,_private_audio:!!track._private_audio}});
         }).catch(()=>{if(connection.open)connection.send({type:'resolved-track',requestId:data.requestId,error:'This file is unavailable to the connected account.'});});return;
       }
       if(data?.type==='confirm'){
         if(snapshot.current||!matchingTVPin(owner.pin,data.pin)){if(!snapshot.current){finish(null);notice('TV confirmation could not be verified. Pair again.');}return;}
         if(!owner.confirmedPin){owner.confirmedPin=true;initialDeadline(TV_CONFIRM_TIMEOUT,'TV confirmation timed out. Try again with the current code.');}
         notice('Confirm '+data.pin+' on your TV.');return;
       }
       if(data?.type==='ready'&&data.v===TV_VERSION){
         if(!snapshot.current&&(!owner.confirmedPin||data.resumed)){finish(null);notice('TV confirmation could not be verified. Pair again.');return;}
         if(snapshot.current&&(!data.resumed||!validState(data.state)))return;
         owner.stopTransport?.();owner.stopTransport=null;clearTVPairingDeadline(owner);owner.reconnecting=false;owner.lostAt=null;setConnecting(false);lastSeen.current=Date.now();
         if(data.resumed&&validState(data.state)){
           seq.current=data.state.ack||0;presentation.current={...presentation.current,...data.state.presentation};update({...data.state,...presentation.current});
         }else{
           const p=localRef.current;
           const state=playerSnapshot(p);state.duration=p.duration||p.currentTrack?.duration_seconds||0;
           presentation.current={...presentation.current,theme:theme(),flowColors:appearanceRef.current.colors,hiddenPalette:appearanceRef.current.hiddenPalette,flow:appearanceRef.current.enabled,flowRequested:appearanceRef.current.wanted};
           const payload=replacePayload(p,presentation.current);
           localRef.current.setExternalPlayback(bridge.current);
           update({...state,...presentation.current});
           send('replace',payload);
         }
         clearTVPairing();clearTVPairingURL();resetPairingAttempts();initialPair=null;initialError='';pending.current=null;notice('Connected to Public TV');return;
       }
       if(data?.type==='state'&&validState(data)){
         lastSeen.current=Date.now();
         if(data.released){owner.releasing=true;if(disconnectWait.current)disconnectWait.current(data);else {finish(data,false);notice('TV disconnected. Playback is paused.');}return;}
         if(data.ack>=seq.current){
           const queue=mergeRemoteQueue(snapshot.current?.queue,data.queue);
           owner.trackRecent(queue[data.currentIndex],data.position,data.isPlaying&&!data.loading&&!data.error,user?.id);
           presentation.current={...presentation.current,lyrics:!!data.lyrics,flow:appearanceRef.current.enabled,flowRequested:appearanceRef.current.wanted};update({...data,...presentation.current,queue});}
         if(data.error)setMessage(data.error);
       }
       if(data?.type==='error'){notice(data.message||'TV could not complete this action.');if(!snapshot.current)finish(null);}
     });
   }
   try{
     const {default:Peer}=await import('peerjs');if(live.current!==owner||expired())return;
     owner.peer=new Peer();owner.peer.on('open',open);owner.peer.on('error',retry);
     owner.retryNow=()=>{clearTimeout(owner.retry);owner.lostAt=Date.now();owner.reconnecting=true;setConnecting(true);notice('Reconnecting to Public TV…');open();};
   }catch{if(live.current===owner){finish(null);notice('This browser cannot connect to Public TV.');}}
 }
 function cancelPairing(){
   if(!live.current||snapshot.current)return;
   clearTVPairing();clearTVPairingURL();initialPair=null;initialError='';pending.current=null;
   finish(null);notice('Pairing canceled. Music stays on this device.');
 }
 useEffect(()=>{
   const interval=setInterval(()=>{
     const owner=live.current;if(!owner||owner.releasing)return;
     if(!snapshot.current){checkTVPairingDeadline(owner);return;}
     if(owner.connection?.open&&!owner.reconnecting){try{owner.connection.send({type:'heartbeat'});if(Date.now()-lastSeen.current>6000)owner.connection.close();}catch{try{owner.connection.close();}catch{}}}
   },1000);
   const leave=()=>{try{send('release');}catch{}finish(null);};
   const checkForeground=()=>{if(!snapshot.current&&live.current)checkTVPairingDeadline(live.current);};
   window.addEventListener('focus',checkForeground);window.addEventListener('pageshow',checkForeground);
   document?.addEventListener?.('visibilitychange',checkForeground);
   window.addEventListener('pagehide',leave);window.addEventListener('account:cleared',leave);
   return()=>{clearInterval(interval);window.removeEventListener('focus',checkForeground);window.removeEventListener('pageshow',checkForeground);document?.removeEventListener?.('visibilitychange',checkForeground);window.removeEventListener('pagehide',leave);window.removeEventListener('account:cleared',leave);leave();};
 },[finish,send]);
 useEffect(()=>{const owner=live.current;if(owner&&owner.user!==(user?.id??null))disconnect(false);},[user?.id,disconnect]);
 const present=useCallback((key,value)=>{
   presentation.current={...presentation.current,[key]:value};
   if(key==='flowRequested')presentation.current.flow=!!value;
   if(send('presentation',presentation.current)&&snapshot.current)update({...snapshot.current,position:remoteClock(snapshot.current),...presentation.current});
 },[send,update]);
 useEffect(()=>{
   const refresh=()=>{if(snapshot.current)present('theme',theme());};
   window.addEventListener('public-theme-change',refresh);
   return()=>window.removeEventListener('public-theme-change',refresh);
 },[present]);
 useEffect(()=>{
   const onPair=event=>{pending.current=event.detail;setCode(event.detail.code);};
   window.addEventListener('public:tv-pair',onPair);return()=>window.removeEventListener('public:tv-pair',onPair);
 },[]);
 useEffect(()=>{
   const value=appearanceRef.current;
   presentation.current={...presentation.current,flowColors:value.colors,hiddenPalette:value.hiddenPalette,flow:value.enabled,flowRequested:value.wanted,theme:theme()};
   if(snapshot.current){send('presentation',presentation.current);update({...snapshot.current,position:remoteClock(snapshot.current),...presentation.current});}
 },[appearance.colors,appearance.hiddenPalette,appearance.wanted,send,update]);
 useEffect(()=>{
   if(!isLoadingAuth&&pending.current?.code===code&&pending.current.expires>Date.now()&&!live.current&&!connecting)connect();
 },[code,isLoadingAuth,user?.id]);
 function reconnect(){
   const owner=live.current;
   if(owner?.retryNow){owner.retryNow();return;}
   if(!owner)connect();
 }
 const remoteSwipeLevel=useCallback(value=>{
   const owner=live.current;
   if(!owner||owner.duck===value)return;
   if(send('duck',value))owner.duck=value;
 },[send]);
 const remotePosition=useCallback(id=>snapshot.current?.queue[snapshot.current.currentIndex]?.id===id?remoteClock(snapshot.current):null,[]);
 const remoteVolume=useCallback(value=>{
   const volume=clamp(value,0,1);
   if(send('volume',volume)&&snapshot.current)update({...snapshot.current,position:remoteClock(snapshot.current),volume,muted:volume>0?false:snapshot.current.muted});
 },[send,update]);
 const remoteMuted=useCallback(value=>{
   if(send('muted',!!value)&&snapshot.current)update({...snapshot.current,position:remoteClock(snapshot.current),muted:!!value});
 },[send,update]);
 const current=session?.queue[session.currentIndex];
 function optimistic(cmd,value,patch){if(send(cmd,value))update({...snapshot.current,position:remoteClock(snapshot.current),...patch});}
 function replace(tracks,index=0,time=0,playing=true,preserve=false){
   const state={...snapshot.current,queue:tracks,currentIndex:tracks.length?Math.max(0,Math.min(tracks.length-1,index)):-1,position:time,isPlaying:playing,duration:tracks[index]?.duration_seconds||0};
   try{const payload=replacePayload({...state,currentTrack:state.queue[state.currentIndex]},presentation.current);payload.preserve=preserve;if(send('replace',payload))update(state);}catch(e){notice(e.message);}
 }
 function edit(cmd,value){try{const state=applyQueueEdit(snapshot.current,cmd,value);const old=snapshot.current;
     const removedCurrent=cmd==='remove'&&value===old.currentIndex;
     replace(state.queue,state.currentIndex,removedCurrent?0:remoteClock(old),old.isPlaying&&state.queue.length>0,!removedCurrent);}catch(e){notice(e.message);}}
 useEffect(()=>{
   if(!session||live.current?.reconnecting||!user?.id)return;
   let alive=true,revision=0;
   const sync=()=>{const version=++revision;return getRecommendationTaste(user.id).then(p=>{if(alive&&version===revision){send('recommendationContext',p);send('autoplay',p.autoplay_enabled);
    const s=snapshot.current;if(s){const hidden=new Set([...p.disliked_track_ids,...p.recent_skip_ids]),queue=s.queue.filter((t,i)=>i<=s.currentIndex||!(t._publicSimilar||t._publicAutoplay)||!hidden.has(t.id));if(queue.length!==s.queue.length)facadeRef.current.setQueue(queue);}}}).catch(()=>notice('Recommendation preferences could not sync. Reconnect to retry.'));};
   sync();window.addEventListener('preferences:changed',sync);window.addEventListener('likes:changed',sync);return()=>{alive=false;window.removeEventListener('preferences:changed',sync);window.removeEventListener('likes:changed',sync);};
 },[!!session,!!session&&!live.current?.reconnecting,user?.id,send]);
 const facade=session?{...local,pureSuspended:true,queue:session.queue,currentIndex:session.currentIndex,currentTrack:current||null,position:remoteClock(session),duration:session.duration,isPlaying:session.isPlaying,volume:session.volume,muted:session.muted,repeat:session.repeat,shuffle:session.shuffle,sleepTimerEndsAt:session.sleepTimerEndsAt,playbackRate:session.playbackRate,dismissed:false,
   autoPlayNext:session.autoPlayNext??local.autoPlayNext,autoplayLoading:session.autoplayLoading||local.autoplayLoading,
   setAutoPlayNext:async value=>{const v=typeof value==='function'?value(snapshot.current.autoPlayNext):!!value;await local.setAutoPlayNext(v);optimistic('autoplay',v,{autoPlayNext:v});},
   device:{kind:'tv',name:'Public TV',connected:!live.current?.reconnecting},
   tv:{lyrics:session.lyrics,flow:session.flow,setLyrics:value=>present('lyrics',value),syncLyrics:value=>send('lyricsRecord',value)},
   togglePlay:()=>optimistic('playing',!snapshot.current.isPlaying,{isPlaying:!snapshot.current.isPlaying}),
   resumePlayback:()=>optimistic('playing',true,{isPlaying:true}),pausePlayback:()=>optimistic('playing',false,{isPlaying:false}),
   seek:value=>optimistic('seek',value,{position:Math.max(0,Math.min(session.duration,value)),timeline:(snapshot.current.timeline||0)+1}),
   getPlaybackPosition:remotePosition,
   prev:()=>send('prev'),next:()=>{if(current&&remoteClock(snapshot.current)<Math.min(30,(session.duration||180)*.3))rememberSkip(user?.id,current.id).catch(()=>{});send('next');},skipBy:value=>send('seek',remoteClock(snapshot.current)+value),
   setVolume:remoteVolume,setMuted:remoteMuted,prepareVolumeControl:()=>()=>{},setSwipeLevel:remoteSwipeLevel,
   setRepeat:value=>{const v=typeof value==='function'?value(snapshot.current.repeat):value;optimistic('repeat',v,{repeat:v});},
   setShuffle:value=>{const v=typeof value==='function'?value(snapshot.current.shuffle):value;optimistic('shuffle',v,{shuffle:v});},
   playTrackAt:(tracks,index=0)=>replace(tracks,index),resumeTrack:(track,time=0,playing=true)=>replace([track],0,time,playing),
   setQueue:value=>{const queue=typeof value==='function'?value(snapshot.current.queue):value;const old=snapshot.current,current=old.queue[old.currentIndex];
     const exact=queue.indexOf(current);
     const idx=exact>=0?exact:queue[old.currentIndex]?.id===current?.id?old.currentIndex:queue.findIndex(t=>t.id===current?.id);
     replace(queue,idx,idx<0?0:remoteClock(old),old.isPlaying&&queue.length>0,idx>=0);},
   setCurrentIndex:index=>send('index',typeof index==='function'?index(snapshot.current.currentIndex):index),playQueueItem:index=>send('index',index),
   addToQueue:t=>edit('add',[t]),addManyToQueue:tracks=>edit('add',tracks),addNextToQueue:t=>edit('addNext',[t]),removeFromQueue:index=>edit('remove',index),moveInQueue:(from,to)=>edit('move',{from,to}),
   syncLoungeQueue:tracks=>{const s=snapshot.current;replace([...s.queue.slice(0,s.currentIndex+1),...s.queue.slice(s.currentIndex+1).filter(t=>!t._loungeRowId),...tracks],s.currentIndex,remoteClock(s),s.isPlaying);},
   clearQueue:()=>replace([],-1,0,false),setPlaybackRate:()=>send('rate',1),setSleepTimer:value=>send('sleep',value),
   acquireNotePreview:()=>{throw Error('Choose this device in Connect to preview audio here.');},
   getAnalyser:()=>null,enableAnalyser:()=>{},
 }:{...local};
 facade.flow={colors:appearance.colors,source:appearance.source,available:appearance.available,enabled:appearance.enabled};
 facade.appearance={hiddenPalette:appearance.hiddenPalette,theme:session?.theme};
 facadeRef.current=facade;
 useEffect(()=>{
   if(!session)return;
   const timer=setInterval(()=>paint(v=>v+1),250);return()=>clearInterval(timer);
 },[!!session]);
 useEffect(()=>{
   if(!session||!current)return;
   try{navigator.mediaSession.metadata=new MediaMetadata({title:current.title,artist:current.artist||current.uploader_name||'',artwork:current.cover_art_url?[{src:current.cover_art_url}]:[]});navigator.mediaSession.playbackState=session.isPlaying?'playing':'paused';if(session.duration>0)navigator.mediaSession.setPositionState({duration:session.duration,position:Math.min(session.duration,remoteClock(session)),playbackRate:session.playbackRate||1});}catch{}
 },[current?.id,session?.isPlaying,session?.position,session?.duration]);
 return {facade,code,setCode,connect,cancelPairing,reconnect,disconnect,connecting,active:!!session,connected:!!session&&!live.current?.reconnecting,message,pairingRequested:!!pending.current||!!initialError};
}
