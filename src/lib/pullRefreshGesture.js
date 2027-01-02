// A pull is a single, downward touch at the actual top of its scroll chain.
export function atPullTop(target,win=window){
 if(win.scrollY>1||win.document.scrollingElement?.scrollTop>1)return false;
 for(let el=target;el&&el!==win.document.body;el=el.parentElement){
  if(el.scrollHeight>el.clientHeight+1&&el.scrollTop>1){
   const overflow=win.getComputedStyle(el).overflowY;
   if(/^(auto|scroll|overlay)$/.test(overflow))return false;
  }
 }
 return true;
}
export function pullTouch(touches,id){return touches?.length===1&&touches[0].identifier===id?touches[0]:null;}
export function pullDistance(start,touch,threshold=70){
 if(!touch)return {cancel:true,pull:0};
 const dy=touch.clientY-start.y,dx=Math.abs(touch.clientX-start.x);
 if(dy<0||(dx>10&&dx>dy))return {cancel:true,pull:0};
 return {cancel:false,pull:dy>4&&dy>dx?Math.min(threshold*1.5,dy*.5):0};
}
export function completedPull(start,event,pull,threshold=70){
 return !!start&&event.touches?.length===0&&Array.from(event.changedTouches||[]).some(touch=>touch.identifier===start.id)&&pull>=threshold;
}
