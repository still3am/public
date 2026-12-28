import {useLayoutEffect,useRef} from "react";
import EmojiGlobe from "./EmojiGlobe";
import {rememberEmoji} from "./noteEmojiCatalog";
export {newEmojiRows,emojiMatch,recentRows,rememberEmoji} from "./noteEmojiCatalog";
export default function NoteEmojiPicker({selected,onSelect,disabled=false}){
 const ref=useRef(null);
 useLayoutEffect(()=>{
   const panel=ref.current?.closest(".note-studio-emoji-panel");
   const scroll=panel?.closest(".note-studio-scroll");
   if(!scroll)return;
   const area=scroll.getBoundingClientRect(),rect=panel.getBoundingClientRect();
   if(rect.bottom>area.bottom||rect.top<area.top)scroll.scrollTop+=rect.top-area.top-8;
 },[]);
 return <div className="note-emoji-picker note-emoji-globe" ref={ref} role="group" aria-label="Choose a note emoji">
   <EmojiGlobe label="Choose a note emoji" selected={selected} disabled={disabled} allowSkinTone onSelect={value=>{rememberEmoji(value);onSelect(value)}}/>
 </div>;
}
