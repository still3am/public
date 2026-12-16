import {Play,X} from 'lucide-react';
export default function TVQueue({player,onClose}){
 return <section className="public-tv-queue" aria-label="Queue"><header><h2>Up next</h2><button type="button" onClick={onClose} aria-label="Close queue"><X/></button></header><ol>{player.queue.map((track,index)=><li key={index} aria-current={index===player.currentIndex?'true':undefined}><button type="button" onClick={()=>player.playQueueItem(index)}><span>{index===player.currentIndex?<Play size={18}/>:String(index+1).padStart(2,'0')}</span><span>{track.title}<small>{track.artist||track.uploader_name}</small></span></button></li>)}</ol></section>;
}
