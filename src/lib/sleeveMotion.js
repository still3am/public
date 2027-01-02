// Native scroll gallery: preserve the visible sleeve across layout changes.
// A short-lived commanded destination makes rapid arrow presses cumulative
// without overriding subsequent direct touch or wheel gestures.
export function sleeveIndex(left,width,count){
 if(!(width>0)||!Number.isFinite(left)||count<1)return 0;
 return Math.max(0,Math.min(count-1,Math.round(left/width)));
}
export function createSleeveMotion(count){
 let index=0,width=0,pending=null;
 const clamp=value=>Math.max(0,Math.min(count-1,value));
 function active(now){if(pending&&now-pending.at>1000)pending=null;return pending;}
 return {
  resize(nextWidth,now=Date.now()){
   if(!(nextWidth>0)||nextWidth===width)return null;
   index=clamp(active(now)?.index??index);width=nextWidth;pending=null;
   return {index,left:index*width};
  },
  scroll(left,nextWidth,now=Date.now()){
   if(nextWidth!==width||!(width>0))return index;
   index=sleeveIndex(left,width,count);
   if(active(now)&&Math.abs(left-pending.index*width)<=2)pending=null;
   return index;
  },
  step(direction,left,now=Date.now()){
   if(!(width>0))return null;
   const base=active(now)?.index??sleeveIndex(left,width,count);
   const next=clamp(base+direction);
   pending={index:next,at:now};
   return {index:next,left:next*width};
  },
  interrupt(){pending=null;},
 };
}
