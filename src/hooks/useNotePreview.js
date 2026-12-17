import {useEffect,useRef,useState} from 'react';
import {usePlayer} from '@/context/PlayerContext';
import {createNotePreview} from '@/lib/notePreview';
export function useNotePreview({active,accountId,scope,resumeOnEnd=false,muted=undefined}){
 const player=usePlayer(),latest=useRef(player),alive=useRef(true),muteRef=useRef(muted);
 latest.current=player;muteRef.current=muted;
 const [state,setState]=useState({trackId:null,playing:false,loading:false,duration:0,position:0,error:""});
 const controller=useRef(null);
 if(!controller.current)controller.current=createNotePreview({resumeOnEnd,acquire:cancel=>latest.current.acquireNotePreview(cancel),createAudio:()=>{const audio=new Audio();audio.volume=latest.current.volume;audio.muted=muteRef.current??latest.current.muted;return audio;},onChange:value=>{if(alive.current)setState(value);}});
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;controller.current.stop();};},[]);
 useEffect(()=>{if(!active)controller.current.stop();},[active]);
 useEffect(()=>()=>controller.current.stop(),[accountId,scope]);
 useEffect(()=>{controller.current.setOutput(player.volume,muted??player.muted,player.audioOutput?.state?.sinkId);},[muted,player.volume,player.muted,player.audioOutput?.state?.sinkId,state.trackId]);
 return {...state,play:(track,ensure=false,selection={})=>controller.current.play(track,ensure,selection),pause:()=>controller.current.pause(),stop:()=>controller.current.stop()};
}