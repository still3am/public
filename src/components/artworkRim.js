// A small, local optical layer for engines without SVG backdrop filters.
// Only visible artwork is drawn. No pixel readback, URL fetch or storage.
export function drawRim(ctx,source,w,h,r){
 ctx.clearRect(0,0,w,h);
 const depth=Math.min(14,Math.min(w,h)*.21);
 // Keep the optical bands aligned to canvas pixels on long, downsampled bars.
 const bands=Math.max(4,Math.min(10,Math.round(depth*source.width/w)));
 for(let i=0;i<bands;i++){
   const t=i/bands,a=depth*t,b=depth*(i+1)/bands;
   const bend=Math.min(depth*.83,11)*(1-t)**2;
   // Ease tangential distortion so the long edges don't stretch sideways.
   const bx=bend*Math.max(.62,Math.min(1,1.75*h/w)),by=bend*Math.max(.62,Math.min(1,1.75*w/h));
   ctx.save();
   ctx.beginPath();
   ctx.roundRect(a,a,w-2*a,h-2*a,Math.max(0,r-a));
   ctx.roundRect(b,b,w-2*b,h-2*b,Math.max(0,r-b));
   ctx.clip("evenodd");
   ctx.globalAlpha=(1-t)**1.25;
   ctx.drawImage(source,-bx,-by,w+2*bx,h+2*by);
   ctx.restore();
 }
}

function artworkAt(x,y){
 for(const node of document.elementsFromPoint(x,y)){
   if(node.closest(".player-dock,.public-mini-rail,.mobile-nav-pill,.mobile-nav-search,.mobile-search-field"))continue;
   if(!node.closest(".app-content"))return null;
   const image=node.tagName==="IMG"?node:node.querySelector(":scope > img");
   if(!image)continue;
   if(!image.complete||!image.naturalWidth||image.closest("[hidden],[aria-hidden=true].hidden"))return null;
   const rect=image.getBoundingClientRect();
   if(rect.width<42||rect.height<42||x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)return null;
   const style=getComputedStyle(image);
   if(style.visibility!=="visible"||Number(style.opacity)<.5)return null;
   return {image,rect,fit:style.objectFit,position:style.objectPosition||"50% 50%",radius:style.borderTopLeftRadius||"0",src:image.currentSrc||image.src};
 }
 return null;
}

function sample(el){
 const box=el.getBoundingClientRect(),w=box.width,h=box.height;
 if(w<32||h<32||el.closest("[data-dragging=true]"))return null;
 const horizontal=w>=h,seen=new Map();
 const count=Math.min(10,Math.ceil(Math.max(w,h)/100));
 for(let i=0;i<count;i++){
   const t=(i+.5)/count;
   for(const edge of [.16,.84]){
     const hit=artworkAt(box.left+w*(horizontal?t:edge),box.top+h*(horizontal?edge:t));
     if(hit)seen.set(hit.image,hit);
   }
 }
 if(!seen.size)return null;
 const radius=Math.min(w/2,h/2,parseFloat(getComputedStyle(el).borderTopLeftRadius)||24);
 return {box,w,h,radius,seen};
}

function aligned(space,value){
 if(value?.endsWith("%"))return space*parseFloat(value)/100;
 if(value?.endsWith("px"))return parseFloat(value);
 return space/2;
}
function unchanged(previous,scene){
 if(!previous || previous.w!==scene.w || previous.h!==scene.h || previous.radius!==scene.radius || previous.seen.size!==scene.seen.size)return false;
 for(const [image,hit] of scene.seen){
   const old=previous.seen.get(image);
   if(!old || old.src!==hit.src || old.fit!==hit.fit || old.position!==hit.position || old.radius!==hit.radius ||
      old.rect.width!==hit.rect.width || old.rect.height!==hit.rect.height ||
      Math.abs((old.rect.left-previous.box.left)-(hit.rect.left-scene.box.left))>.5 ||
      Math.abs((old.rect.top-previous.box.top)-(hit.rect.top-scene.box.top))>.5)return false;
 }
 return true;
}
function render(el,item,scene){
 if(!scene){item.scene=null;if(item.rim)item.rim.hidden=true;return}
 if(item.rim && !item.rim.hidden && unchanged(item.scene,scene))return;
 const {box,w,h,radius,seen}=scene;
 if(!item.rim){
   item.rim=document.createElement("canvas");
   item.rim.setAttribute("aria-hidden","true");
   item.rim.className="pm-artwork-rim";
   item.buffer=document.createElement("canvas");
   el.appendChild(item.rim);
 }
 const {rim,buffer}=item;
 const scale=Math.min(.8,840/Math.max(w,h));
 const width=Math.ceil(w*scale),height=Math.ceil(h*scale);
 if(rim.width!==width||rim.height!==height){
   rim.width=buffer.width=width;rim.height=buffer.height=height;
 }
 const input=buffer.getContext("2d"),out=rim.getContext("2d");
 if(!input||!out||!out.roundRect){rim.hidden=true;return}
 input.setTransform(width/w,0,0,height/h,0,0);
 input.clearRect(0,0,w,h);
 for(const {image,rect,fit,position,radius:corner} of seen.values()){
   const x=rect.left-box.left,y=rect.top-box.top;
   const [px,py]=position.split(" ");
   const sx=rect.width/image.naturalWidth,sy=rect.height/image.naturalHeight;
   const ratio=fit==="cover"?Math.max(sx,sy):fit==="contain"?Math.min(sx,sy):0;
   const curve=(parseFloat(corner)||0)*(corner.endsWith("%")?Math.min(rect.width,rect.height)/100:1);
   const dw=ratio?image.naturalWidth*ratio:rect.width,dh=ratio?image.naturalHeight*ratio:rect.height;
   input.save();
   input.beginPath();input.roundRect(x,y,rect.width,rect.height,curve);input.clip();
   input.drawImage(image,x+aligned(rect.width-dw,px),y+aligned(rect.height-dh,py),dw,dh);
   input.restore();
 }
 out.setTransform(width/w,0,0,height/h,0,0);
 drawRim(out,buffer,w,h,radius);
 rim.hidden=false;
 item.scene=scene;
}

export function observeArtwork(nodes){
 let frame=0,last=-100,settleTimer;
 function paint(now){
   frame=0;
   if(document.hidden)return;
   if(now-last<32){schedule();return}
   last=now;
   const batch=[];
   for(const [el,item] of nodes){
     if(el.matches(".glass-sample,.mobile-search-field"))continue;
     batch.push([el,item,sample(el)]);
   }
   for(const [el,item,scene] of batch){
     try{render(el,item,scene)}catch{if(item.rim)item.rim.hidden=true}
   }
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(paint)}
 function dockMoved(){schedule();clearTimeout(settleTimer);settleTimer=setTimeout(schedule,450)}
 function clearArtwork(){
   clearTimeout(settleTimer);cancelAnimationFrame(frame);frame=0;
   for(const item of nodes.values())if(item.rim){item.scene=null;item.rim.hidden=true;item.rim.width=0;item.buffer.width=0}
 }
 window.addEventListener("account:cleared",clearArtwork);
 window.addEventListener("popstate",schedule);
 function settled(e){if(nodes.has(e.target)||e.target.tagName==="IMG")schedule()}
 document.addEventListener("transitionend",settled,true);
 document.addEventListener("animationend",settled,true);
 document.addEventListener("pointerup",schedule,true);
 function loaded(e){if(e.target.tagName==="IMG")schedule()}
 document.addEventListener("load",loaded,true);
 window.addEventListener("resize",schedule);
 document.addEventListener("visibilitychange",schedule);
 return {schedule,dockMoved,stop(){
   clearTimeout(settleTimer);cancelAnimationFrame(frame);
   window.removeEventListener("account:cleared",clearArtwork);
   window.removeEventListener("popstate",schedule);
   document.removeEventListener("transitionend",settled,true);
   document.removeEventListener("animationend",settled,true);
   document.removeEventListener("pointerup",schedule,true);
   document.removeEventListener("load",loaded,true);
   window.removeEventListener("resize",schedule);
   document.removeEventListener("visibilitychange",schedule);
 }};
}
