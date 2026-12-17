import {Camera,Images,LayoutGrid,Music2,Plus,Video} from 'lucide-react';
import ArtworkFlow from '@/components/ArtworkFlow';

export default function MomentCreateChoices({media,track,busy,onBrowse,onCamera,onCollage,onMusic}){
 return <section className="moment-create-start" aria-label="Create options">
  <div className="moment-create-tiles">
   <button type="button" disabled={busy} onClick={onBrowse}><Images aria-hidden="true"/><strong>Photos &amp; video</strong><small>Add from device</small></button>
   <button type="button" disabled={busy} onClick={onMusic} data-selected={Boolean(track)}>{track?.cover_art_url&&<ArtworkFlow url={track.cover_art_url} active/>}<Music2 aria-hidden="true"/><strong>Music</strong><small>{track?.title||'Find your soundtrack'}</small></button>
   <button type="button" disabled={busy} onClick={onCollage}><LayoutGrid aria-hidden="true"/><strong>Collage</strong><small>Combine 2–6 photos</small></button>
  </div>
  <div className="moment-gallery-header"><div><strong>From your device</strong><span>{media.length?media.length+' selected':'Choose what to share'}</span></div><button type="button" disabled={busy} onClick={onBrowse}><Plus size={16}/>{media.length?'Change':'Select'}</button></div>
  <div className="moment-create-grid">
   <button type="button" disabled={busy} onClick={onCamera}><Camera aria-hidden="true"/><span>Camera</span></button>
   {media.map((item,index)=><figure key={item.url} className="moment-create-thumbnail">
      {item.type==='image'?<img src={item.url} alt={'Selected photo '+(index+1)} />:<><Video size={25} aria-hidden="true"/><span>Selected video</span></>}
      <figcaption>{index+1}</figcaption>
   </figure>)}
   {!media.length&&<button type="button" disabled={busy} onClick={onBrowse}><Images aria-hidden="true"/><span>Photo library</span></button>}
  </div>
 </section>;
}
