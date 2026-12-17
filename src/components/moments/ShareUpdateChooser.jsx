import {Bookmark,ChevronRight,Disc3,MessageCircle} from 'lucide-react';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import './share-update-chooser.css';

export default function ShareUpdateChooser({hasNote=false,hasDraft=false,onChoose,onClose}){
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="home-update-chooser" onCloseAutoFocus={event=>event.preventDefault()}>
  <DialogHeader><DialogTitle>Share an update</DialogTitle><DialogDescription>Start with a Note or make a Moment.</DialogDescription></DialogHeader>
  <button type="button" onClick={()=>onChoose('note')}><MessageCircle size={20}/><span><strong>{hasNote?'Edit your Note':'Note'}</strong><small>A thought or a song for 24 hours</small></span><ChevronRight size={17}/></button>
  {hasDraft&&<button type="button" onClick={()=>onChoose('draft')}><Bookmark size={20}/><span><strong>Resume draft</strong><small>Your unfinished Moment in this tab</small></span><ChevronRight size={17}/></button>}
  <button type="button" onClick={()=>onChoose('moment')}><Disc3 size={20}/><span><strong>Moment</strong><small>Artwork, lyrics, photos or video with a song</small></span><ChevronRight size={17}/></button>
 </DialogContent></Dialog>;
}
