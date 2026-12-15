import {useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {TV_VERSION,TV_PREFIX,TV_LEASE,TV_RECONNECT,digits,mediaIds,playerSnapshot,clamp} from '@/lib/tvProtocol';

export default function useTVReceiver(player){
 const latest=useRef(player);latest.current=player;
 const [code,setCode]=useState(''),[pin,setPin]=useState(''),[paired,setPaired]=useState(false),[error,setError]=useState(''),[preferences,setPreferences]=useState({lyrics:false,flow:true,motion:'flow',speed:.85}),[lyricsRecord,setLyricsRecord]=useState(null);
 const actions=useRef({}),settings=useRef(preferences);settings.current=preferences;
 useEffect(()=>{
   let peer,connection,owner=null,disposed=false,ack=0,lastBeat=0,generation=0,chain=Promise.resolve(),leasePaused=false;
   const cache=new Map();
   function report(extra={}){
     if(disposed||!connection?.open||!owner)return;
     connection.send({...playerSnapshot(latest.current,ack),duration:latest.current.duration||latest.current.currentTrack?.duration_seconds||0,...settings.current,...extra});
   }
   function presentation(v){
     if(!v||typeof v!=='object')return;
     const theme={};for(const key of ['background','foreground','card','muted','muted-foreground','border','ring']){
       const value=v.theme?.[key];if(typeof value==='string'&&/^[-+\d.%\s]+$/.test(value)&&value.length<60)theme['--'+key]=value;
     }
     const next={lyrics:!!v.lyrics,flow:v.flow!==false,motion:v.motion==='still'?'still':'flow',speed:clamp(v.speed||.85,.35,1.6),theme};
     settings.current=next;setPreferences(next);
   }
   async function replace(v,version){
     const ids=mediaIds(v?.ids),old=latest.current;
     if(!ids.length){old.clearQueue();return;}
     const tracks=[];
     // Bounded batches preserve duplicate queue entries and avoid a request burst.
     for(let offset=0;offset<ids.length;offset+=6){
       const rows=await Promise.all(ids.slice(offset,offset+6).map(async id=>{
         let track=cache.get(id);
         if(!track){track=await base44.entities.Track.get(id);if(!track?.is_published||track.approval_status!=='approved')throw Error('This song is unavailable on Public TV.');cache.set(id,track);}
         return track;
       }));
       if(disposed||version!==generation)return;tracks.push(...rows);
     }
     const index=Math.floor(clamp(v.index,0,tracks.length-1));
     presentation(v.presentation);
     old.setRepeat(['off','one','all'].includes(v.repeat)?v.repeat:'off');old.setShuffle(!!v.shuffle);
     old.setVolume(clamp(v.volume,0,1));old.setMuted(!!v.muted);
     const playing=!!v.playing,time=clamp(v.time,0,tracks[index].duration_seconds||86400);
     const same=old.currentTrack?.id===tracks[index].id;
     if(same&&old.currentIndex===index){
       old.setQueue(tracks);
       if(Math.abs((old.getPlaybackPosition(old.currentTrack.id)||old.position)-time)>1)old.seek(time);
       if(playing!==old.isPlaying)playing?old.resumePlayback():old.pausePlayback();
     }else old.restoreSession({queue:tracks,currentIndex:index,position:time,repeat:v.repeat,shuffle:!!v.shuffle},playing);
   }
   async function command(data,channel){
     if(disposed||channel!==connection||!owner||data.v!==TV_VERSION||!Number.isSafeInteger(data.seq)||data.seq<=ack)return;
     const p=latest.current,v=data.value;
     try{
       switch(data.cmd){
         case 'replace': await replace(v,generation);break;
         case 'playing': if(v)p.resumePlayback();else p.pausePlayback();break;
         case 'seek':p.seek(clamp(v,0,p.duration||p.currentTrack?.duration_seconds||0));break;
         case 'prev':p.prev();break;
         case 'next':p.next();break;
         case 'index':if(Number.isInteger(v)&&v>=0&&v<p.queue.length)p.playQueueItem(v);break;
         case 'volume':p.setVolume(clamp(v,0,1));break;
         case 'muted':p.setMuted(!!v);break;
         case 'repeat':if(['off','one','all'].includes(v))p.setRepeat(v);break;
         case 'shuffle':p.setShuffle(!!v);break;
         case 'duck':p.setSwipeLevel(clamp(v,0,1));break;
         case 'rate':p.setPlaybackRate(clamp(v,.5,2));break;
         case 'sleep':p.setSleepTimer(clamp(v,0,1440));break;
         case 'presentation':presentation(v);break;
         case 'lyricsRecord':if(v?.trackId===p.currentTrack?.id&&JSON.stringify(v).length<=200000){setLyricsRecord(v);}break;
         case 'release':{
           generation++;p.pausePlayback();p.setSwipeLevel(1);ack=data.seq;
           report({released:true,isPlaying:false});owner=null;setPaired(false);setPin('');return;
         }
         default:throw Error('This TV does not support that control.');
       }
       setError('');
     }catch(e){setError(e.message||'TV playback could not update.');channel.send({type:'error',message:e.message||'TV playback could not update.'});}
     if(disposed||channel!==connection)return;
     // Report after React commits the shared player's state, never acknowledge
     // a new command using the previous track or clock.
     await new Promise(resolve=>setTimeout(resolve,40));
     ack=data.seq;report();
   }
   function release(){generation++;latest.current.pausePlayback();report({released:true,isPlaying:false});owner=null;const old=connection;connection=null;setTimeout(()=>old?.close(),100);setPaired(false);setPin('');setError('');}
   actions.current={accept(){if(!connection?.open)return;owner=actions.current.pendingToken;ack=0;lastBeat=Date.now();leasePaused=false;setPaired(true);setPin('');setError('');connection.send({type:'ready',v:TV_VERSION});},release};
   const interval=setInterval(()=>{
     if(!owner)return;
     if(Date.now()-lastBeat>TV_LEASE&&!leasePaused){generation++;latest.current.pausePlayback();leasePaused=true;setError('Connection interrupted. Playback paused.');}
     if(Date.now()-lastBeat>TV_RECONNECT){release();return;}
     report();
   },500);
   const playerError=e=>{setError(e.detail);report({error:e.detail});};
   window.addEventListener('player:error',playerError);
   import('peerjs').then(({default:Peer})=>{
     if(disposed)return;
     const key=digits(10);peer=new Peer(TV_PREFIX+key);
     peer.on('open',()=>setCode(key));
     peer.on('disconnected',()=>{if(!disposed){setError('Reconnecting…');try{peer.reconnect();}catch{}}});
     peer.on('error',()=>setError('Connection unavailable. Check your network and try again.'));
     peer.on('connection',channel=>{
       let approved=false,timeout=setTimeout(()=>{if(!approved)channel.close();},60000);
       channel.on('close',()=>{clearTimeout(timeout);if(channel===connection&&!owner){setPin('');connection=null;}});
       channel.on('data',data=>{
         if(disposed)return;
         if(data?.type==='hello'){
           if(data.v!==TV_VERSION||typeof data.token!=='string'||data.token.length<20||data.token.length>100){channel.close();return;}
           if(owner&&data.token!==owner){channel.send({type:'error',message:'This TV is already connected.'});channel.close();return;}
           if(connection?.open&&connection!==channel&&!owner){channel.close();return;}
           connection=channel;
           if(owner===data.token){approved=true;clearTimeout(timeout);lastBeat=Date.now();setError('');channel.send({type:'ready',v:TV_VERSION,resumed:true,state:{...playerSnapshot(latest.current,ack),...settings.current}});return;}
           if(!/^\d{4}$/.test(data.pin)){channel.close();return;}
           actions.current.pendingToken=data.token;setPin(data.pin);channel.send({type:'confirm',pin:data.pin});return;
         }
         if(channel!==connection||!owner)return;
         approved=true;clearTimeout(timeout);lastBeat=Date.now();
         if(data?.type==='heartbeat'){report();return;}
         if(data?.type==='command')chain=chain.then(()=>command(data,channel)).catch(()=>setError('TV playback could not update.'));
       });
     });
   }).catch(()=>setError('This browser cannot connect. Use a browser with WebRTC support.'));
   return()=>{disposed=true;generation++;clearInterval(interval);window.removeEventListener('player:error',playerError);peer?.destroy();latest.current.pausePlayback();};
 },[]);
 return {code,pin,paired,error,preferences,lyricsRecord,accept:()=>actions.current.accept?.(),release:()=>actions.current.release?.()};
}
