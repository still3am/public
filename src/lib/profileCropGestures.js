import {cropGeometry,INITIAL_CROP} from "./profileCrop.js";
const clamp=(n,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(n))?Number(n):0));
export function normalizedCrop(crop){
 const rotation=((Math.round((Number(crop?.rotation)||0)/90)*90)%360+360)%360;
 return {zoom:clamp(crop?.zoom??1,1,4),x:clamp(crop?.x??0,-1,1),y:clamp(crop?.y??0,-1,1),rotation};
}
const center=points=>points.reduce((p,q)=>({x:p.x+q.x/points.length,y:p.y+q.y/points.length}),{x:0,y:0});
const distance=points=>points.length===2?Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y):1;
export function startCropGesture(points,crop,rect,image){
 if(![1,2].includes(points.length)||!rect?.width||!rect?.height||!image?.width||!image?.height)return null;
 return {points:points.map(p=>({...p})),crop:normalizedCrop(crop),rect:{left:rect.left,top:rect.top,width:rect.width,height:rect.height},iw:image.width,ih:image.height};
}
export function moveCropGesture(gesture,points,rect){
 if(!gesture||gesture.points.length!==points.length||![1,2].includes(points.length))return null;
 const {crop,iw,ih,rect:original}=gesture;
 // If orientation/viewport changed or the canvas moved, do not apply a delta
 // from a different coordinate system. Caller can rebase on current pointers.
 if(["left","top","width","height"].some(k=>Math.abs(original[k]-rect[k])>1))return null;
 const {width:w,height:h,left,top}=rect,base=cropGeometry(iw,ih,w,h,crop),a=center(gesture.points),b=center(points);
 const zoom=points.length===2?clamp(crop.zoom*distance(points)/Math.max(1,distance(gesture.points)),1,4):crop.zoom;
 const next={...crop,zoom},geo=cropGeometry(iw,ih,w,h,next),ratio=geo.scale/base.scale;
 // Keep the image point under the original pinch midpoint under the new
 // midpoint. At crop bounds the image stops instead of revealing empty space.
 const cx=b.x-left-(a.x-left-base.cx)*ratio,cy=b.y-top-(a.y-top-base.cy)*ratio;
 return normalizedCrop({...next,x:geo.dx?(cx-w/2)/geo.dx:0,y:geo.dy?(cy-h/2)/geo.dy:0});
}
export function resetCrop(){return {...INITIAL_CROP};}
