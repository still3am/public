import {useState} from "react";
import {Dialog,DialogContent,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import MusicVideoSearch from "@/components/upload/MusicVideoSearch";
import {base44} from "@/api/base44Client";
import {Loader2,X} from "lucide-react";
import {trackYoutubeIds,youtubeThumbnail} from "@/lib/youtubeVideo";

// Lets the uploader stack as many YouTube music videos as they like on a track,
// using the same finder as the upload and edit screens.
export default function TrackVideoLinksDialog({track,onClose,onSaved}){
 const [list,setList]=useState(()=>trackYoutubeIds(track));
 const [saving,setSaving]=useState(false);
 const [notice,setNotice]=useState("");
 const changed=list.join()!==trackYoutubeIds(track).join();

 function add(id){
  if(!id)return;
  setList(previous=>previous.includes(id)||previous.length>=12?previous:[...previous,id]);
  setNotice("");
 }

 async function save(){
  if(saving||!changed)return;
  setSaving(true);setNotice("");
  try{
   await base44.entities.Track.update(track.id,{music_video_youtube_ids:list,music_video_youtube_id:list[0]||""});
   onSaved?.(list);
   onClose();
  }catch{
   setNotice("The video links couldn't be saved. Try again.");
  }finally{setSaving(false);}
 }

 return <Dialog open onOpenChange={(open)=>{if(!open&&!saving)onClose();}}>
  <DialogContent className="max-w-lg">
   <DialogHeader><DialogTitle>Music videos</DialogTitle></DialogHeader>
   <div className="max-h-[70dvh] space-y-3 overflow-y-auto overscroll-contain pr-1">
    {list.length>0&&<ul className="space-y-2">{list.map((id,index)=>
     <li key={id} className="flex items-center gap-3 rounded-xl border border-border p-2">
      <img src={youtubeThumbnail(id)} alt="" loading="lazy" className="h-12 w-20 flex-shrink-0 rounded-lg object-cover"/>
      <span className="min-w-0 flex-1 truncate text-xs font-semibold">{index===0?"Main video":"Video "+(index+1)}</span>
      <button type="button" onClick={()=>setList(previous=>previous.filter(row=>row!==id))} disabled={saving} aria-label={"Remove video "+(index+1)} className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"><X size={16}/></button>
     </li>)}
    </ul>}
    <MusicVideoSearch value="" onChange={add} title={track.title} artist={track.artist} durationSeconds={track.duration_seconds||0} disabled={saving}/>
    <p className="text-xs text-muted-foreground">{list.length} {list.length===1?"video":"videos"} on this song. Add as many as you like, up to 12.</p>
   </div>
   {notice&&<p role="status" className="text-xs text-muted-foreground">{notice}</p>}
   <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
    <button type="button" onClick={onClose} disabled={saving} className="min-h-11 rounded-full border border-border px-4 text-xs font-semibold disabled:opacity-40">Cancel</button>
    <button type="button" onClick={save} disabled={saving||!changed} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-foreground px-4 text-xs font-semibold text-background disabled:opacity-40">{saving&&<Loader2 size={14} className="animate-spin"/>}Save videos</button>
   </div>
  </DialogContent>
 </Dialog>;
}