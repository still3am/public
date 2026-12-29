// Use the same tenth-second precision for keyboard/touch nudges and the native range.
export function clampMomentClipStart(value,maxStart){
 const max=Math.max(0,Number(maxStart)||0);
 return Math.min(max,Math.max(0,Math.round((Number(value)||0)*10)/10));
}

export function momentClipTime(value){
 const tenths=Math.max(0,Math.round((Number(value)||0)*10));
 const seconds=Math.floor(tenths/10);
 const fraction=tenths%10;
 return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+(fraction?'.'+fraction:'');
}

// Editing the soundtrack can seek the audio without restarting the video or changing slides.
export function momentDraftClipPosition({start,length,position,videoTime,startChanged}){
 const first=Math.max(0,Number(start)||0),span=Math.max(.1,Number(length)||0);
 if(Number.isFinite(videoTime)&&videoTime>=0)return first+videoTime%span;
 if(startChanged||!Number.isFinite(position)||position<first||position>=first+span)return first;
 return position;
}

// Turn a point on the full-song waveform into the clip's left edge. The
// anchor preserves where the listener grabbed the selection (not its center).
export function waveformClipStart({fraction,total,duration,anchor}){
 const song=Math.max(0,Number(total)||0),span=Math.min(song,Math.max(0,Number(duration)||0));
 const position=Math.min(1,Math.max(0,Number(fraction)||0))*song;
 return clampMomentClipStart(position-Math.min(span,Math.max(0,Number(anchor)||0)),song-span);
}
