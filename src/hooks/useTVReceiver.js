import {tvSessionId,PAIR_TTL,TV_CONFIRM_TIMEOUT} from '@/lib/tvPairing';
import {useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {TV_VERSION,TV_PREFIX,TV_LEASE,TV_RECONNECT,digits,mediaIds,playerSnapshot,publicTrack,clamp,retainedTVTrack} from '@/lib/tvProtocol';

export default function useTVReceiver(player){
 const latest=useRef(player);latest.current=player;
 const [startup,setStartup]=useState('starting'),[code,setCode]=useState(''),[pairSession,setPairSession]=useState(''),[expires,setExpires]=useState(0),[pin,setPin]=useState(''),[paired,setPaired]=useState(false),[error,setError]=useState(''),[preferences,setPreferences]=useState({lyrics:false,flow:true,motion:'flow',speed:.85}),[lyricsRecord,setLyricsRecord]=useState(null);
 const actions=useRef({}),settings=useRef(preferences);settings.current=preferences;
 useEffect(()=>{
   let peer,connection,owner=null,disposed=false,ack=0,lastBeat=0,generation=0,chain=Promise.resolve(),leasePaused=false,timeline=0,PeerClass=null,pairNonce='',pairExpiry=0,helloAttempts=[],startupTimer,bootGeneration=0,retiring=false,pendingApproval=null;
   const cache=new Map(),resolutions=new Map();
   function clearPrivate(){cache.clear();for(const pending of resolutions.values()){clearTimeout(pending.timer);pending.reject(Error('TV authorization ended.'));}resolutions.clear();}
   function resolveTrack(id){
     if(!owner||!connection?.open)return Promise.reject(Error('Reconnect your account to play this file.'));
     const requestId=tvSessionId();return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{resolutions.delete(requestId);reject(Error('File authorization timed out. Reconnect and retry.'));},12000);resolutions.set(requestId,{resolve,reject,timer});connection.send({type:'resolve-track',id,requestId});});
   }

   function report(extra={}){
     if(disposed||!connection?.open||!owner)return;
     try{connection.send({...playerSnapshot(latest.current,ack),duration:latest.current.duration||latest.current.currentTrack?.duration_seconds||0,timeline,...settings.current,...extra});}catch{try{connection.close();}catch{}}
   }
   function presentation(v){
     if(!v||typeof v!=='object')return;
     const theme={};for(const key of ['background','foreground','card','muted','muted-foreground','border','ring']){
       const value=v.theme?.[key]??v.theme?.['--'+key];if(typeof value==='string'&&/^[-+\d.%\s]+$/.test(value)&&value.length<60)theme['--'+key]=value;
     }
     const hiddenPalette=!!v.hiddenPalette,flowRequested=v.flowRequested!==false;
     const flowColors=Array.isArray(v.flowColors)&&v.flowColors.length>=2&&v.flowColors.length<=5&&v.flowColors.every(c=>typeof c==="string"&&/^#[0-9a-f]{6}$/i.test(c))?v.flowColors:null;
     const next={flowColors,lyrics:!!v.lyrics,hiddenPalette,flowRequested,flow:flowRequested,motion:v.motion==='still'?'still':'flow',speed:clamp(v.speed||.85,.35,1.6),theme};
     settings.current=next;setPreferences(next);
   }
   async function replace(v,version){
     const ids=mediaIds(v?.ids);let old=latest.current;
     if(!ids.length){old.clearQueue();return;}
     const requested=Math.floor(clamp(v.index,0,ids.length-1));
     const selectedId=ids[requested];
     const retainedRow=retainedTVTrack(old,ids,requested,v.preserve);
     const selected=retainedRow?null:await resolveTrack(selectedId);
     if(disposed||version!==generation)return;
     // Start the active song after one authorization read. The shared player
     // resolves upcoming audio on demand, so a long queue cannot delay handoff.
     const tracks=ids.map((id,index)=>{
       if(index===requested&&retainedRow)return {...retainedRow,_publicSimilar:!!v.tracks?.[index]?._publicSimilar,_publicAutoplay:!!v.tracks?.[index]?._publicAutoplay};
       if(index===requested){let first=selected;return {...selected,audio_url:'',_tv_resolve:()=>{const value=first;first=null;return value||resolveTrack(id);},_publicSimilar:!!v.tracks?.[index]?._publicSimilar,_publicAutoplay:!!v.tracks?.[index]?._publicAutoplay};}
       const metadata=v.tracks?.[index]?.id===id?publicTrack(v.tracks[index]):{id,title:'Loading song…'};
       return {...metadata,_tv_resolve:()=>resolveTrack(id)};
     });
     old=latest.current;
     // The queue index identifies which occurrence of a repeated song is playing.
     const retained=v.preserve && tracks[v.index]?.id===old.currentTrack?.id ? v.index : -1;
     const index=retained>=0?retained:Math.floor(clamp(v.index,0,tracks.length-1));
     presentation(v.presentation);
     old.setRepeat(['off','one','all'].includes(v.repeat)?v.repeat:'off');old.setShuffle(!!v.shuffle);
     if(typeof v.autoPlayNext==='boolean')old.setAutoPlayNext(v.autoPlayNext);
     old.setVolume(clamp(v.volume,0,1));old.setMuted(!!v.muted);
     const playing=v.preserve&&retained>=0?old.isPlaying:!!v.playing,time=v.preserve?(retained>=0?(old.getPlaybackPosition(old.currentTrack.id)??old.position):0):clamp(v.time,0,tracks[index].duration_seconds||86400);
     const same=old.currentTrack?.id===tracks[index].id;
     if(same&&old.currentIndex===index){
       old.setQueue(tracks);
       if(Math.abs((old.getPlaybackPosition(old.currentTrack.id)??old.position)-time)>1)old.seek(time);
       if(playing!==old.isPlaying)playing?old.resumePlayback():old.pausePlayback();
     }else old.restoreSession({queue:tracks,currentIndex:index,position:time,repeat:v.repeat,shuffle:!!v.shuffle},playing);
   }
   async function command(data,channel){
     if(disposed||channel!==connection||!owner||data.v!==TV_VERSION||!Number.isSafeInteger(data.seq)||data.seq<=ack)return;
     const p=latest.current,v=data.value;
     try{
       switch(data.cmd){
         case 'replace': await replace(v,generation);break;
         case 'playing': if(v)await p.resumePlayback();else p.pausePlayback();break;
         case 'seek':timeline++;p.seek(clamp(v,0,p.duration||p.currentTrack?.duration_seconds||0));break;
         case 'prev':p.prev();break;
         case 'next':p.next();break;
         case 'index':if(Number.isInteger(v)&&v>=0&&v<p.queue.length)p.playQueueItem(v);break;
         case 'volume':p.setVolume(clamp(v,0,1));break;
         case 'muted':p.setMuted(!!v);break;
         case 'repeat':if(['off','one','all'].includes(v))p.setRepeat(v);break;
         case 'shuffle':p.setShuffle(!!v);break;
         case 'autoplay':p.setAutoPlayNext(!!v);break;
         case 'recommendationContext':if(v&&typeof v==='object'&&JSON.stringify(v).length<100000)p.setRecommendationContext(v);break;
         case 'duck':p.setSwipeLevel(clamp(v,0,1));break;
         case 'rate':p.setPlaybackRate(1);break; // Legacy controllers cannot retime music.
         case 'sleep':p.setSleepTimer(clamp(v,0,1440));break;
         case 'presentation':presentation(v);break;
         case 'lyricsRecord':if(v?.trackId===p.currentTrack?.id&&JSON.stringify(v).length<=200000){setLyricsRecord(v);}break;
         case 'release':{
           ack=data.seq;release();return;
         }
         default:throw Error('This TV does not support that control.');
       }
       setError('');
     }catch(e){if(disposed||channel!==connection||!owner)return;setError(e.message||'TV playback could not update.');channel.send({type:'error',message:e.message||'TV playback could not update.'});}
     if(disposed||channel!==connection)return;
     // Report after React commits the shared player's state, never acknowledge
     // a new command using the previous track or clock.
     await new Promise(resolve=>setTimeout(resolve,0));
     ack=data.seq;report();
   }
   function release(){retiring=true;generation++;chain=Promise.resolve();clearPrivate();latest.current.pausePlayback();latest.current.setRecommendationContext(null);latest.current.setSwipeLevel(1);try{report({released:true,isPlaying:false});}catch{}latest.current.clearQueue();setLyricsRecord(null);owner=null;pendingApproval=null;const old=connection;connection=null;setCode('');setStartup('starting');setTimeout(()=>{old?.close();if(!owner&&!disposed&&!connection)rotate();},100);setPaired(false);setPin('');setError('');}
   function decline(message='TV pairing was declined.'){if(owner||!pendingApproval)return;const pending=pendingApproval;pendingApproval=null;connection=null;setPin('');try{pending.channel.send({type:'error',message});}catch{}try{pending.channel.close();}catch{}rotate();}
   actions.current={accept(){
     const pending=pendingApproval;
     if(owner||!connection?.open||!pending||pending.channel!==connection)return;
     if(Date.now()>=pending.expires||Date.now()>=pairExpiry){decline('TV confirmation expired. Use the new code.');return;}
     pending.approve();pendingApproval=null;owner=pending.token;ack=0;lastBeat=Date.now();leasePaused=false;setPaired(true);setPin('');setError('');
     try{connection.send({type:'ready',v:TV_VERSION});}catch{release();}
   },decline,release,presentation:value=>{presentation({...settings.current,...value});report();},seek:value=>{timeline++;latest.current.seek(value);report();},rotate};
   const interval=setInterval(()=>{
     if(!owner){if(pendingApproval&&Date.now()>=pendingApproval.expires){decline('TV confirmation expired. Use the new code.');return;}if(PeerClass&&pairExpiry&&Date.now()>=pairExpiry){rotate();}return;}
     if(Date.now()-lastBeat>TV_LEASE&&!leasePaused){generation++;latest.current.pausePlayback();leasePaused=true;setError('Connection interrupted. Playback paused.');}
     if(Date.now()-lastBeat>TV_RECONNECT){release();return;}
     report();
   },250);
   const playerError=e=>{setError(e.detail);report({error:e.detail});};
   window.addEventListener('player:error',playerError);
   function rotate(){
     if(disposed||!PeerClass||owner)return;
     retiring=false;clearTimeout(startupTimer);setStartup('starting');setError('');
     const old=peer;peer=null;pendingApproval=null;connection=null;try{old?.destroy();}catch{}setPin('');
     const key=digits(6),candidate=new PeerClass(TV_PREFIX+key);peer=candidate;
     pairNonce=tvSessionId();pairExpiry=Date.now()+PAIR_TTL;
     setCode('');setPairSession(pairNonce);setExpires(pairExpiry);
     startupTimer=setTimeout(()=>{if(peer===candidate&&!disposed){setStartup('error');setError('TV connection timed out. Reconnecting automatically.');}},12000);
     candidate.on('open',()=>{if(peer===candidate){clearTimeout(startupTimer);startupTimer=null;setStartup('ready');setCode(key);setError('');}});
     candidate.on('disconnected',()=>{if(!disposed&&peer===candidate){
       setStartup('reconnecting');setError('Reconnecting…');
       if(!owner){setCode('');clearTimeout(startupTimer);startupTimer=setTimeout(()=>{if(!disposed&&peer===candidate&&!owner){setStartup('error');setError('TV reconnection timed out. Reconnecting automatically.');}},12000);}
       try{candidate.reconnect();}catch{if(!owner){clearTimeout(startupTimer);startupTimer=null;setStartup('error');setError('TV connection unavailable. Reconnecting automatically.');}}
     }});
     candidate.on('error',error=>{if(peer!==candidate||disposed)return;if(owner){setError('Connection interrupted. Reconnecting…');return;}if(error.type==='unavailable-id'){rotate();return;}clearTimeout(startupTimer);startupTimer=null;setCode('');setStartup('error');setError('Connection unavailable. Check your network and try again.');});
     candidate.on('connection',channel=>{
       let approved=false,timeout=setTimeout(()=>{if(!approved)channel.close();},TV_CONFIRM_TIMEOUT);
       const approve=()=>{approved=true;clearTimeout(timeout);};
       channel.on('close',()=>{clearTimeout(timeout);if(channel===connection&&!owner){pendingApproval=null;setPin('');connection=null;}});
       channel.on('data',data=>{
         if(disposed||retiring||peer!==candidate)return;
         if(data?.type==='hello'){
           if(pendingApproval?.channel===channel&&!owner){
             if(data.v===TV_VERSION&&data.token===pendingApproval.token&&data.pin===pendingApproval.pin&&Date.now()<pendingApproval.expires){channel.send({type:'confirm',pin:pendingApproval.pin});}
             else channel.close();
             return;
           }
           if(owner!==data.token){
             helloAttempts=helloAttempts.filter(at=>Date.now()-at<60000);
             const invalid=Date.now()>=pairExpiry||data.session&&data.session!==pairNonce,limited=helloAttempts.length>=10;
             if(!limited)helloAttempts.push(Date.now());
             if(invalid||limited){channel.send({type:'error',message:invalid?'TV pairing code expired or invalid. Use the current code.':'Too many pairing attempts. Wait a minute.'});setTimeout(()=>channel.close(),100);return;}
           }
           if(data.v!==TV_VERSION||typeof data.token!=='string'||data.token.length<20||data.token.length>100){channel.close();return;}
           if(owner&&data.token!==owner){channel.send({type:'error',message:'This TV is already connected.'});setTimeout(()=>channel.close(),100);return;}
           if(connection?.open&&connection!==channel&&!owner){channel.close();return;}
           connection=channel;
           if(owner===data.token){approve();lastBeat=Date.now();setError('');channel.send({type:'ready',v:TV_VERSION,resumed:true,state:{...playerSnapshot(latest.current,ack),...settings.current,presentation:settings.current,timeline}});return;}
           if(!/^\d{4}$/.test(data.pin)){channel.close();return;}
           clearTimeout(timeout);
           const pending={channel,token:data.token,pin:data.pin,expires:Math.min(pairExpiry,Date.now()+TV_CONFIRM_TIMEOUT),approve};
           pendingApproval=pending;timeout=setTimeout(()=>{if(pendingApproval===pending&&!owner)decline('TV confirmation expired. Use the new code.');},Math.max(0,pending.expires-Date.now()));
           setPin(data.pin);try{channel.send({type:'confirm',pin:data.pin});}catch{decline();}return;
         }
         if(channel!==connection||!owner)return;
         approved=true;clearTimeout(timeout);lastBeat=Date.now();
         if(data?.type==='resolved-track'){
           const pending=resolutions.get(data.requestId);if(!pending)return;clearTimeout(pending.timer);resolutions.delete(data.requestId);
           if(data.error||!data.track?.audio_url)pending.reject(Error(data.error||'No playable file available.'));else pending.resolve(data.track);return;
         }
         if(data?.type==='heartbeat'){report();return;}
         if(data?.type==='command'){
           // Release supersedes an in-flight file resolution; never wait for the old queue.
           if(data.cmd==='release'&&data.v===TV_VERSION&&Number.isSafeInteger(data.seq)&&data.seq>ack){ack=data.seq;release();return;}
           chain=chain.then(()=>command(data,channel)).catch(()=>{if(!disposed&&channel===connection&&owner)setError('TV playback could not update.');});
         }
       });
     });
   }
   function boot(){
     if(PeerClass){rotate();return;}
     const version=++bootGeneration;setStartup('starting');setError('');clearTimeout(startupTimer);
     startupTimer=setTimeout(()=>{if(!disposed&&version===bootGeneration){setStartup('error');setError('TV connection could not start. Check your connection.');}},12000);
     import('peerjs').then(({default:Peer})=>{if(!disposed&&version===bootGeneration){clearTimeout(startupTimer);PeerClass=Peer;rotate();}}).catch(()=>{if(!disposed&&version===bootGeneration){clearTimeout(startupTimer);setStartup('error');setError('Connection could not start. Check your connection.');}});
   }
   actions.current.retry=()=>{
     if(owner){if(peer?.disconnected){try{peer.reconnect();}catch{setError('Could not reconnect. Try again.');}}return;}
     boot();
   };
   const foreground=()=>{
     if(!owner&&pendingApproval&&Date.now()>=pendingApproval.expires){decline('TV confirmation expired. Use the new code.');return true;}
     if(!owner&&PeerClass&&pairExpiry&&Date.now()>=pairExpiry){rotate();return true;}
     if(owner&&Date.now()-lastBeat>TV_LEASE&&!leasePaused){generation++;latest.current.pausePlayback();leasePaused=true;setError('Connection interrupted. Playback paused.');}
     if(owner&&Date.now()-lastBeat>TV_RECONNECT){release();return true;}
     return false;
   };
   const online=()=>{if(foreground())return;if(!owner&&startupTimer)boot();else if(peer?.disconnected){try{peer.reconnect();}catch{}}};
   window.addEventListener('focus',foreground);window.addEventListener('pageshow',foreground);document?.addEventListener?.('visibilitychange',foreground);
   window.addEventListener('online',online);boot();
   return()=>{disposed=true;clearPrivate();latest.current.clearQueue();generation++;bootGeneration++;clearTimeout(startupTimer);window.removeEventListener('online',online);window.removeEventListener('focus',foreground);window.removeEventListener('pageshow',foreground);document?.removeEventListener?.('visibilitychange',foreground);clearInterval(interval);window.removeEventListener('player:error',playerError);peer?.destroy();latest.current.pausePlayback();};
 },[]);
 return {startup,retry:()=>actions.current.retry?.(),code,pairSession,expires,pin,paired,error,preferences,lyricsRecord,setPresentation:value=>actions.current.presentation?.(value),seek:value=>actions.current.seek?.(value),newCode:()=>actions.current.rotate?.(),accept:()=>actions.current.accept?.(),decline:()=>actions.current.decline?.(),release:()=>actions.current.release?.()};
}
