import {useMemo,useState,useEffect,useRef} from "react";
import {usePlaylistCover} from "@/hooks/usePlaylistCover";
import MotionGradient from "@/components/MotionGradient";

function Artwork({playlist}) {
 const cover=usePlaylistCover(playlist);
 const [failed,setFailed]=useState("");
 return cover && failed!==cover
  ? <img src={cover} alt="" draggable={false} onError={()=>setFailed(cover)} className="w-full h-full object-cover"/>
  : <span className="absolute inset-0" style={{background:"radial-gradient(circle at 25% 15%,#8de5e0,transparent 64%),linear-gradient(135deg,#435cb5,#ae65bd)"}}/>;
}

export function usePlaylistShortcuts(playlists){
 return useMemo(()=> (playlists||[]).map(playlist=>{
   function Cover({size=22,className,...props}){
     const edge=size>=22?32:size+6;
     const ref=useRef(null);
     const [visible,setVisible]=useState(typeof IntersectionObserver==="undefined");
     useEffect(()=>{
       if(visible || !ref.current)return;
       const observer=new IntersectionObserver(([entry])=>{if(entry.isIntersecting){setVisible(true);observer.disconnect()}});
       observer.observe(ref.current);
       return ()=>observer.disconnect();
     },[visible]);
     return <span ref={ref} {...props} aria-hidden="true" className={"inline-block relative overflow-hidden shrink-0 rounded-lg "+(className||"")} style={{width:edge,height:edge}}>
       {!visible?null:playlist.flow_colors?.length ? <MotionGradient colors={playlist.flow_colors} speed={0.5} className="absolute inset-0"/> : <Artwork playlist={playlist}/>}
     </span>
   }
   return ["/playlist/"+playlist.id,playlist.name||"Untitled playlist",Cover];
 }),[playlists]);
}