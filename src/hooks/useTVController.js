import {useCallback,useEffect,useRef,useState} from 'react';
import {useAuth} from '@/lib/AuthContext';
import {TV_PREFIX,TV_VERSION,TV_LEASE,TV_RECONNECT,digits,validState,remoteClock,replacePayload,applyQueueEdit,playerSnapshot} from '@/lib/tvProtocol';

const initialCode=typeof location!=='undefined'?location.hash.match(/^#tv=(\d{10})$/)?.[1]||'':'';
if(initialCode)history.replaceState(history.state,'',location.pathname+location.search);
export default function useTVController(local){
 const {user}=useAuth();
 const localRef=useRef(local);localRef.current=local;
 const [code,setCode]=useState(initialCode),[session,setSession]=useState(null),[message,setMessage]=useState(''),[connecting,setConnecting]=useState(false);
 const live=useRef(null),snapshot=useRef(null),seq=useRef(0),lastSeen=useRef(0),facadeRef=useRef(null),disconnectWait=useRef(null);
 const presentation=useRef({lyrics:false,flow:true,motion:'flow',speed:.85,theme:null});
 const [,paint]=useState(0);
 const update=useCallback(s=>{snapshot.current={...s,receivedAt:performance.now()};setSession(snapshot.current);},[]);
 const notice=message=>{setMessage(message);window.dispatchEvent(new CustomEvent('player:device',{detail:message}));};
 const send=useCallback((cmd,value)=>{
   const connection=live.current?.connection;
   if(!connection?.open||live.current?.reconnecting){setMessage('Reconnecting to Public TV…');return false;}
   connection.send({type:'command',v:TV_VERSION,seq:++seq.current,cmd,value});return true;
 },[]);
 const bridge=useRef(null);
 if(!bridge.current)bridge.current=Object.fromEntries(['resumePlayback','pausePlayback','prev','next','seek','skipBy'].map(name=>[name,(...args)=>facadeRef.current?.[name]?.(...args)]));
 function theme(){const style=getComputedStyle(document.querySelector('.public-app')||document.documentElement);return Object.fromEntries(['background','foreground','card','muted','muted-foreground','border','ring'].map(key=>[key,style.getPropertyValue('--'+key).trim()]));}
 const finish=useCallback((state,autoplay=false)=>{
   const old=live.current;live.current=null;old?.peer?.destroy();clearTimeout(old?.retry);clearTimeout(old?.timeout);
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
   if(!/^\d{10}$/.test(code)){notice('Enter the 10-digit TV code.');return;}
   if(live.current||connecting)return;
   setConnecting(true);notice('Connecting to Public TV…');
   const owner={token:crypto.randomUUID(),peer:null,connection:null,reconnecting:false,started:Date.now(),retry:null,timeout:null};
   live.current=owner;
   function retry(){
     if(live.current!==owner)return;
     if(!snapshot.current){finish(null);notice('TV unavailable. Check the code and try again.');return;}
     owner.reconnecting=true;update({...snapshot.current,isPlaying:false});notice('Reconnecting to Public TV…');
     owner.lostAt??=Date.now();
     if(Date.now()-owner.lostAt>TV_RECONNECT){notice('TV connection lost. Choose this device to continue.');return;}
     clearTimeout(owner.retry);owner.retry=setTimeout(open,2000);
   }
   function open(){
     if(live.current!==owner)return;
     if(owner.peer.disconnected){try{owner.peer.reconnect();}catch{};owner.retry=setTimeout(open,2000);return;}
     const connection=owner.peer.connect(TV_PREFIX+code,{reliable:true});owner.connection=connection;
     connection.on('open',()=>connection.send({type:'hello',v:TV_VERSION,pin:digits(4),token:owner.token}));
     connection.on('error',()=>{if(owner.connection===connection)retry();});
     connection.on('close',()=>{if(owner.connection===connection&&!owner.releasing)retry();});
     connection.on('data',data=>{
       if(live.current!==owner||owner.connection!==connection)return;
       if(data?.type==='confirm'){notice('Confirm '+data.pin+' on your TV.');return;}
       if(data?.type==='ready'&&data.v===TV_VERSION){
         clearTimeout(owner.timeout);owner.reconnecting=false;owner.lostAt=null;setConnecting(false);lastSeen.current=Date.now();
         if(data.resumed&&validState(data.state)){
           seq.current=data.state.ack||0;update({...data.state,...presentation.current});
         }else{
           const p=localRef.current;
           const state=playerSnapshot(p);state.duration=p.duration||p.currentTrack?.duration_seconds||0;
           presentation.current.theme=theme();
           const payload=replacePayload(p,presentation.current);
           localRef.current.setExternalPlayback(bridge.current);
           update({...state,...presentation.current});
           send('replace',payload);
         }
         notice('Connected to Public TV');return;
       }
       if(data?.type==='state'&&validState(data)){
         lastSeen.current=Date.now();
         if(data.released){owner.releasing=true;if(disconnectWait.current)disconnectWait.current(data);else {finish(data,false);notice('TV disconnected. Playback is paused.');}return;}
         if(data.ack>=seq.current)update({...data,...presentation.current,queue:data.queue.map((t,i)=>({...((snapshot.current?.queue[i]?.id===t.id?snapshot.current.queue[i]:snapshot.current?.queue.find(old=>old.id===t.id))||{}),...t}))});
         if(data.error)setMessage(data.error);
       }
       if(data?.type==='error'){notice(data.message||'TV could not complete this action.');}
     });
   }
   try{
     const {default:Peer}=await import('peerjs');if(live.current!==owner)return;
     owner.peer=new Peer();owner.peer.on('open',open);owner.peer.on('error',retry);
     owner.timeout=setTimeout(()=>{if(live.current===owner&&!snapshot.current){finish(null);notice('Pairing expired. Try connecting again.');}},60000);
   }catch{finish(null);notice('This browser cannot connect to Public TV.');}
 }
 useEffect(()=>{
   const interval=setInterval(()=>{
     const owner=live.current;if(!owner||!snapshot.current||owner.releasing)return;
     if(owner.connection?.open&&!owner.reconnecting){owner.connection.send({type:'heartbeat'});if(Date.now()-lastSeen.current>6000){owner.connection.close();}}
   },1000);
   const leave=()=>{try{send('release');}catch{}finish(null);};
   window.addEventListener('pagehide',leave);window.addEventListener('account:cleared',leave);
   return()=>{clearInterval(interval);window.removeEventListener('pagehide',leave);window.removeEventListener('account:cleared',leave);leave();};
 },[finish,send]);
 useEffect(()=>{const owner=live.current;if(owner&&owner.user!==undefined&&owner.user!==user?.id)disconnect(false);if(owner)owner.user=user?.id;},[user?.id,disconnect]);
 const present=useCallback((key,value)=>{
   presentation.current={...presentation.current,[key]:value};
   if(send('presentation',presentation.current)&&snapshot.current)update({...snapshot.current,...presentation.current});
 },[send,update]);
 useEffect(()=>{
   const refresh=()=>{if(snapshot.current)present('theme',theme());};
   window.addEventListener('public-theme-change',refresh);
   return()=>window.removeEventListener('public-theme-change',refresh);
 },[present]);
 const current=session?.queue[session.currentIndex];
 function optimistic(cmd,value,patch){if(send(cmd,value))update({...snapshot.current,...patch});}
 function replace(tracks,index=0,time=0,playing=true){
   const state={...snapshot.current,queue:tracks,currentIndex:tracks.length?Math.max(0,Math.min(tracks.length-1,index)):-1,position:time,isPlaying:playing,duration:tracks[index]?.duration_seconds||0};
   try{const payload=replacePayload({...state,currentTrack:state.queue[state.currentIndex]},presentation.current);if(send('replace',payload))update(state);}catch(e){notice(e.message);}
 }
 function edit(cmd,value){try{const state=applyQueueEdit(snapshot.current,cmd,value);replace(state.queue,state.currentIndex,remoteClock(snapshot.current),snapshot.current.isPlaying);}catch(e){notice(e.message);}}
 const facade=session?{...local,pureSuspended:true,queue:session.queue,currentIndex:session.currentIndex,currentTrack:current||null,position:remoteClock(session),duration:session.duration,isPlaying:session.isPlaying,volume:session.volume,muted:session.muted,repeat:session.repeat,shuffle:session.shuffle,sleepTimerEndsAt:session.sleepTimerEndsAt,playbackRate:session.playbackRate,dismissed:false,
   device:{kind:'tv',name:'Public TV',connected:!live.current?.reconnecting},
   tv:{lyrics:session.lyrics,flow:session.flow,setLyrics:value=>present('lyrics',value),setFlow:value=>present('flow',value),syncLyrics:value=>send('lyricsRecord',value)},
   togglePlay:()=>optimistic('playing',!snapshot.current.isPlaying,{isPlaying:!snapshot.current.isPlaying}),
   resumePlayback:()=>optimistic('playing',true,{isPlaying:true}),pausePlayback:()=>optimistic('playing',false,{isPlaying:false}),
   seek:value=>optimistic('seek',value,{position:Math.max(0,Math.min(session.duration,value))}),
   getPlaybackPosition:id=>snapshot.current?.queue[snapshot.current.currentIndex]?.id===id?remoteClock(snapshot.current):null,
   prev:()=>send('prev'),next:()=>send('next'),skipBy:value=>send('seek',remoteClock(snapshot.current)+value),
   setVolume:value=>optimistic('volume',value,{volume:value}),setMuted:value=>optimistic('muted',value,{muted:value}),prepareVolumeControl:()=>()=>{},setSwipeLevel:value=>send('duck',value),
   setRepeat:value=>{const v=typeof value==='function'?value(snapshot.current.repeat):value;optimistic('repeat',v,{repeat:v});},
   setShuffle:value=>{const v=typeof value==='function'?value(snapshot.current.shuffle):value;optimistic('shuffle',v,{shuffle:v});},
   playTrackAt:(tracks,index=0)=>replace(tracks,index),resumeTrack:(track,time=0,playing=true)=>replace([track],0,time,playing),
   setQueue:value=>{const queue=typeof value==='function'?value(snapshot.current.queue):value;const old=snapshot.current,idx=queue.findIndex(t=>t.id===old.queue[old.currentIndex]?.id);replace(queue,idx,remoteClock(old),old.isPlaying);},
   setCurrentIndex:index=>send('index',typeof index==='function'?index(snapshot.current.currentIndex):index),playQueueItem:index=>send('index',index),
   addToQueue:t=>edit('add',[t]),addManyToQueue:tracks=>edit('add',tracks),addNextToQueue:t=>edit('addNext',[t]),removeFromQueue:index=>edit('remove',index),moveInQueue:(from,to)=>edit('move',{from,to}),
   syncLoungeQueue:tracks=>{const s=snapshot.current;replace([...s.queue.slice(0,s.currentIndex+1),...s.queue.slice(s.currentIndex+1).filter(t=>!t._loungeRowId),...tracks],s.currentIndex,remoteClock(s),s.isPlaying);},
   clearQueue:()=>replace([],-1,0,false),setPlaybackRate:value=>send('rate',value),setSleepTimer:value=>send('sleep',value),
   acquireNotePreview:()=>{throw Error('Choose this device in Connect to preview audio here.');},
   getAnalyser:()=>null,enableAnalyser:()=>{},
 }:local;
 facadeRef.current=facade;
 useEffect(()=>{
   if(!session)return;
   const timer=setInterval(()=>paint(v=>v+1),250);return()=>clearInterval(timer);
 },[!!session]);
 useEffect(()=>{
   if(!session||!current)return;
   try{navigator.mediaSession.metadata=new MediaMetadata({title:current.title,artist:current.artist||current.uploader_name||'',artwork:current.cover_art_url?[{src:current.cover_art_url}]:[]});navigator.mediaSession.playbackState=session.isPlaying?'playing':'paused';if(session.duration>0)navigator.mediaSession.setPositionState({duration:session.duration,position:Math.min(session.duration,remoteClock(session)),playbackRate:session.playbackRate||1});}catch{}
 },[current?.id,session?.isPlaying,session?.position,session?.duration]);
 return {facade,code,setCode,connect,disconnect,connecting,active:!!session,connected:!!session&&!live.current?.reconnecting,message};
}
