// Identical magnetic pickup geometry for PUBLIC desktop, tablet and phone.
const ORDER=["left","right","top","bottom"];
export const RAIL_PICKUP_MS=300;
export const railPickupSlop=pointerType=>pointerType==="touch"?9:6;
export const railVertical=edge=>edge==="left"||edge==="right";
export function railTarget(point,bounds,eligible,previous){
 const edges=ORDER.filter(edge=>eligible.includes(edge));
 if(!edges.length)return {edge:previous,distance:Infinity,turnDistance:0};
 const d={left:point.x-bounds.left,right:bounds.right-point.x,top:point.y-bounds.top,bottom:bounds.bottom-point.y};
 const closest=edges.reduce((a,b)=>d[b]<d[a]?b:a);
 const threshold=Math.min(46,10+Math.max(0,d[closest])*.15);
 const before=edges.includes(previous)?previous:closest;
 const next=d[closest]+threshold<d[before]?closest:before;
 return {edge:next,distance:d[next],turnDistance:Math.min(126,Math.min(bounds.right-bounds.left,bounds.bottom-bounds.top)*.18)};
}
export function railGrab(edge,rect,point){
 const x=(point.x-rect.left)/Math.max(1,rect.width),y=(point.y-rect.top)/Math.max(1,rect.height);
 return railVertical(edge)?{along:y,across:x}:{along:x,across:y};
}
export function railGrabPixels(edge,rect,grab){
 return railVertical(edge)?{x:rect.width*grab.across,y:rect.height*grab.along}:{x:rect.width*grab.along,y:rect.height*grab.across};
}
export function railTranslate(point,base,grab,bounds){
 const left=Math.max(bounds.left,Math.min(bounds.right-base.width,point.x-grab.x));
 const top=Math.max(bounds.top,Math.min(bounds.bottom-base.height,point.y-grab.y));
 return {x:left-base.left,y:top-base.top};
}
export function railLandingMotion(from,to){
 const x=from.left+from.width/2-to.left-to.width/2,y=from.top+from.height/2-to.top-to.height/2;
 const distance=Math.hypot(x,y);
 return {x,y,distance,duration:Math.min(465,170+Math.sqrt(distance)*11),easing:"cubic-bezier(.22,.72,.25,1)"};
}
