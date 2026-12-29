import MomentMedia from './MomentMedia';
import {ReelCaption} from './ReelEntryChrome';
import './moment-share-canvas.css';

// The same presentation component the reel uses, inside a consistently
// proportioned 9:16 canvas. Review, share and preview all render this, so the
// backdrop, crop, card, media, caption and lyrics timing match the feed.
export default function MomentDraftCanvas({draft,active,onActive,motion=true,editorPlay=false,editorPlayHost=null,showCaption=false,fullscreen=false}){
 return <div className={'moment-draft-frame'+(fullscreen?' is-preview':' is-share')} data-format={draft.moment_style}>
  <MomentMedia key={draft.id} post={draft} draftPreview draftPlayback active={active} onActive={onActive}
   draftMotion={motion} editorPlay={editorPlay} editorPlayHost={editorPlayHost} card/>
  {showCaption&&String(draft.caption||'').trim()?<div className="moment-draft-caption"><ReelCaption text={draft.caption}/></div>:null}
 </div>;
}