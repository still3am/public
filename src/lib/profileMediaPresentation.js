// Only the currently visible, enabled, unoccluded media instance animates.
export function profileMediaKind(videoSrc,gifSrc){
 return videoSrc?"video":gifSrc?"gif":"poster";
}
export function mediaRectVisible(rect,width,height){
 return !!rect&&rect.width>0&&rect.height>0&&rect.right>0&&rect.bottom>0&&rect.left<width&&rect.top<height;
}
export function profileMediaCanAnimate({motion,active,reduced,intersecting,visible,failed}){
 return !!(motion&&active&&!reduced&&intersecting&&visible&&!failed);
}
export function fallbackPoster({mode,mobileViewport,poster,mobile}){
 if(mode!=="preferred"||!poster||!mobile||mobile===poster)return null;
 return mobileViewport?"desktop":"mobile";
}
