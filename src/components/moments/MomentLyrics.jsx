import {useEffect,useRef,useState} from 'react';
import {findLyricIndex} from '@/lib/lyricClock';
import {loadMomentLyrics,lyricLinesInClip} from '@/lib/momentLyrics';

// Timed lyrics for a Moment clip. The active line follows the real audio clock
// (which already includes the clip start offset), so seeking, pausing and
// looping stay in sync without duplicating any timing logic.
export default function MomentLyrics({track,start=0,duration=15,active=false,readTime,draft=false}){
 const [state,setState]=useState(track?.id?'loading':'idle');
 const [lines,setLines]=useState([]);
 const [index,setIndex]=useState(-1);
 const list=useRef(null),read=useRef(readTime);
 read.current=readTime;
 const clip=lyricLinesInClip(lines,start,duration);

 useEffect(()=>{
  if(!track?.id){setState('idle');setLines([]);return;}
  let cancelled=false;
  const controller=new AbortController();
  setState('loading');setLines([]);
  loadMomentLyrics(track,{signal:controller.signal}).then(result=>{
   if(cancelled)return;
   setLines(result.timed);
   setState('ready');
  }).catch(error=>{
   if(cancelled||error?.name==='AbortError')return;
   setLines([]);
   setState('unavailable');
  });
  return()=>{cancelled=true;controller.abort();};
 },[track?.id,track?.title,track?.artist]);

 useEffect(()=>{
  setIndex(findLyricIndex(lyricLinesInClip(lines,start,duration),Number(start)||0));
 },[lines,start,duration]);

 useEffect(()=>{
  if(!active)return;
  let frame=0,last=null;
  const windowLines=lyricLinesInClip(lines,start,duration);
  const tick=()=>{
   const time=Number(read.current?.());
   if(Number.isFinite(time)){
    const next=findLyricIndex(windowLines,time);
    if(next!==last){last=next;setIndex(next);}
   }
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
  return()=>cancelAnimationFrame(frame);
 },[active,lines,start,duration]);

 useEffect(()=>{
  const box=list.current,node=box?.querySelector('[data-active=true]');
  if(!box||!node)return;
  box.scrollTop=Math.max(0,node.offsetTop-box.clientHeight/2+node.offsetHeight/2);
 },[index,lines,start,duration]);

 return <div ref={list} className="moment-synced-lyrics" role="list" aria-label="Lyrics" data-state={state}>
  {state==='loading'&&<p className="moment-synced-note" role="status">Loading lyrics…</p>}
  {state==='ready'&&!clip.length&&<p className="moment-synced-note">{draft?'No timed lyrics in this section. Choose another part of the song.':'Timed lyrics aren’t available for this section.'}</p>}
  {state==='unavailable'&&<p className="moment-synced-note">{draft?'Timed lyrics aren’t available for this song. Add a short excerpt you have permission to share.':'Timed lyrics aren’t available for this song.'}</p>}
  {clip.map((line,position)=><p key={position} role="listitem" data-active={position===index} data-near={Math.abs(position-index)===1||undefined}>{line.text==='♪'?'♪':line.text}</p>)}
 </div>;
}