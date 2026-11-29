import {useState} from "react";
import {Dialog,DialogContent,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import MusicVideoSearch from "@/components/upload/MusicVideoSearch";
import {base44} from "@/api/base44Client";
import {Loader2} from "lucide-react";
import {isYoutubeVideoId} from "@/lib/youtubeVideo";

// Lets the uploader add, swap or drop the track's YouTube video straight from
// the track page, using the same finder as the upload and edit screens.
export default function TrackVideoLinkDialog({track,onClose,onSaved}){
 const [value,setValue]=useState(isYoutubeVideoId(track.music_video_youtube_id)?track.music_video_youtube_id:"");
 const [saving,setSaving]=useState(false);
 const [notice,setNotice]=useState("");
 const valid=isYoutubeVideoId(value);

 async function save(id){
  if(saving)return;
  setSaving(true);setNotice("");
  try{
   await base44.entities.Track.update(track.id,{music_video_youtube_id:id});
   onSaved?.(id);
   onClose();
  }catch{
   setNotice("The video link couldn't be saved. Try again.");
  }finally{setSaving(false);}
 }

 return <Dialog open onOpenChange={(open)=>{if(!open&&!saving)onClose();}}>
  <DialogContent className="max-w-lg">
   <DialogHeader><DialogTitle>Music video</DialogTitle></DialogHeader>
   <MusicVideoSearch value={value} onChange={setValue} title={track.title} artist={track.artist} durationSeconds={track.duration_seconds||0} disabled={saving}/>
   {notice&&<p role="status" className="text-xs text-muted-foreground">{notice}</p>}
   <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
    {valid&&<button type="button" onClick={()=>save("")} disabled={saving} className="mr-auto min-h-11 px-3 text-xs font-semibold text-muted-foreground hover:text-foreground disabled:opacity-40">Remove video</button>}
    <button type="button" onClick={onClose} disabled={saving} className="min-h-11 rounded-full border border-border px-4 text-xs font-semibold disabled:opacity-40">Cancel</button>
    <button type="button" onClick={()=>save(value)} disabled={saving||!valid} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-foreground px-4 text-xs font-semibold text-background disabled:opacity-40">{saving&&<Loader2 size={14} className="animate-spin"/>}Save link</button>
   </div>
  </DialogContent>
 </Dialog>;
}