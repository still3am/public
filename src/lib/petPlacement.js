import {PET_SIZE,petRunway} from "./publicPet.js";
export const FLYING_PETS=Object.freeze(["owl","dragon","songbird","bat","butterfly","phoenix","griffin","pegasus","celestialserpent"]);
export const canFly=kind=>FLYING_PETS.includes(kind);
export const BALLOON_INSET=72;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const extent=n=>Number.isFinite(n)&&n>0?n:0;
const rect=r=>r&&[r.left,r.top,r.right,r.bottom].every(Number.isFinite)&&r.right>r.left&&r.bottom>r.top;
const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
const width=r=>r.right-r.left,height=r=>r.bottom-r.top;
// Select a clear rectangular flight zone from the safe viewport, subtracting
// the dock, Search and mini-player. Never fly across the actual controls.
export function petFlightArea(viewport,obstacles=[],balloon=false){
 if(!viewport||![viewport.width,viewport.height].every(Number.isFinite))return null;
 const minHeight=balloon?BALLOON_INSET+PET_SIZE:PET_SIZE,initial={left:balloon?18:10,top:52,right:viewport.width-(balloon?18:10),bottom:viewport.height-16};
 if(width(initial)<PET_SIZE||height(initial)<minHeight)return null;
 let zones=[initial];
 for(const o of obstacles.filter(rect)){
  const pad=balloon?22:10,b={left:o.left-pad,top:o.top-pad,right:o.right+pad,bottom:o.bottom+pad};
  zones=zones.flatMap(z=>!overlap(z,b)?[z]:[
   {...z,right:Math.min(z.right,b.left)},{...z,left:Math.max(z.left,b.right)},
   {...z,bottom:Math.min(z.bottom,b.top)},{...z,top:Math.max(z.top,b.bottom)}
  ].filter(r=>width(r)>=PET_SIZE&&height(r)>=minHeight));
  zones=zones.sort((a,b)=>width(b)*height(b)-width(a)*height(a)).slice(0,24);
 }
 return zones.sort((a,b)=>width(b)*height(b)-width(a)*height(a))[0]||null;
}
export function petDockPlacement(dock,edge,viewport,obstacles=[],kind){
 if(!rect(dock)||!["top","bottom","left","right"].includes(edge))return null;
 if(canFly(kind)||edge==="top"){
  const motion=canFly(kind)?"fly":"balloon",balloon=motion==="balloon",area=petFlightArea(viewport,[dock,...obstacles],balloon);
  if(!area)return null;
  const inset=balloon?BALLOON_INSET:0,travelX=Math.max(0,width(area)-PET_SIZE),travelY=Math.max(0,height(area)-PET_SIZE-inset);
  const roost=balloon?null:petRoostPlacement(dock,edge,area,viewport,obstacles,kind);return {x:area.left,y:area.top+inset,travel:travelX,travelX,travelY,vertical:false,angle:0,dockEdge:edge,motion,roost};
 }
 // Vertical navigation: feet on its top rim, not its side, and always upright.
 if(edge==="left"||edge==="right"){
  const center=(dock.left+dock.right)/2,w=Math.max(PET_SIZE,width(dock)),left=clamp(center-w/2,2,Math.max(2,viewport.width-w-2));
  const p=petRunway({...dock,left,right:left+w},"bottom",viewport,obstacles);
  return p?{...p,angle:0,dockEdge:edge,motion:"perch"}:null;
 }
 const p=petRunway(dock,"bottom",viewport,obstacles);return p?{...p,dockEdge:edge,motion:"perch"}:null;
}
// Exact normalized corners of the CSS flight cycle. Drag projects onto the
// same closed path, so release resumes without teleporting.
export const FLIGHT_ROUTE=Object.freeze([[0,0.08,0.48],[0.041667,0.09431,0.36871],[0.083333,0.13627,0.265],[0.125,0.20302,0.17594],[0.166667,0.29,0.10761],[0.208333,0.3913,0.06465],[0.25,0.5,0.05],[0.291667,0.6087,0.06465],[0.333333,0.71,0.10761],[0.375,0.79698,0.17594],[0.416667,0.86373,0.265],[0.458333,0.90569,0.36871],[0.5,0.92,0.48],[0.541667,0.90569,0.59129],[0.583333,0.86373,0.695],[0.625,0.79698,0.78406],[0.666667,0.71,0.85239],[0.708333,0.6087,0.89535],[0.75,0.5,0.91],[0.791667,0.3913,0.89535],[0.833333,0.29,0.85239],[0.875,0.20302,0.78406],[0.916667,0.13627,0.695],[0.958333,0.09431,0.59129],[1,0.08,0.48]]);
export function petFlightProject(x,y,travelX,travelY,seconds){
 const X=extent(travelX),Y=extent(travelY),period=Number.isFinite(seconds)&&seconds>0?seconds:29;x=clamp(Number.isFinite(x)?x:0,0,X);y=clamp(Number.isFinite(y)?y:0,0,Y);
 let best=null;
 for(let i=1;i<FLIGHT_ROUTE.length;i++){
  const [a,ax,ay]=FLIGHT_ROUTE[i-1],[b,bx,by]=FLIGHT_ROUTE[i],dx=(bx-ax)*X,dy=(by-ay)*Y,px=ax*X,py=ay*Y,den=dx*dx+dy*dy;
  const t=den?clamp(((x-px)*dx+(y-py)*dy)/den,0,1):0,nx=px+t*dx,ny=py+t*dy,dist=(x-nx)**2+(y-ny)**2;
  if(!best||dist<best.dist)best={x:nx,y:ny,dist,delay:-(a+(b-a)*t)*period,direction:dx<0?-1:1};
 }
 return best;
}

// Direct finger tracking throughout the measured clear rectangle. The path
// projection is only used to determine a smooth departure after dropping.
export function petFlightFreePosition(x,y,travelX,travelY){return {x:clamp(Number.isFinite(x)?x:0,0,extent(travelX)),y:clamp(Number.isFinite(y)?y:0,0,extent(travelY))};}


// Each airborne species keeps its own patrol pace. The visible route clock
// and the release projection use the same period, avoiding a phase jump.
export function petFlightSeconds(kind,base,motion){
 const seconds=Number.isFinite(base)&&base>0?base:29;
 const rate=motion==="balloon"?1.22:({owl:1.06,dragon:.94,songbird:.82,bat:.9,butterfly:1.12,phoenix:.88,griffin:.92,pegasus:.96,celestialserpent:1.24})[kind]||1;
 return Math.round(clamp(seconds*rate,16,60)*10)/10;
}
// Only an intentional drop in the lower part of a sufficiently tall, clear
// flight zone lands. Mid-air releases simply glide home; balloons never land.
// Targets stay inside that same safe rectangle: no new obstacle crossings.
export function petFlightReleasePlan(x,y,travelX,travelY,seconds,{motion="fly",moved=false,cancelled=false,reduced=false}={}){
 const release=petFlightFreePosition(x,y,travelX,travelY),height=extent(travelY);
 const lands=motion==="fly"&&moved&&!cancelled&&!reduced&&height>=96&&release.y>=height*.76;
 const landing=lands?petFlightFreePosition(release.x,Math.min(height,release.y+Math.min(38,height*.1)),travelX,travelY):null;
 const origin=landing||release;
 const route=petFlightProject(origin.x,origin.y,travelX,travelY,seconds);
 const distance=route?Math.hypot(origin.x-route.x,origin.y-route.y):0;
 return {release,landing,route,landingMs:landing?Math.round(clamp(190+(landing.y-release.y)*3.8,190,360)):0,
  glideMs:reduced||distance<=2?0:Math.round(clamp(220+distance*2.2,240,800))};
}

/** Bounded pet habitat motion: offsets are relative to its centered button.
 * Measure the actual stage and pet geometry, independent of screen dimensions. */
export function petHabitatBounds(stage,pet,origin={x:0,y:0},margin=8){
 if(!rect(stage)||!rect(pet)||![origin.x,origin.y].every(Number.isFinite))return {minX:0,maxX:0,minY:0,maxY:0};
 const axis=(start,end,childStart,childEnd,offset)=>{
  const low=start+margin-childStart+offset,high=end-margin-childEnd+offset;
  return low<=high?[Math.round(low),Math.round(high)]:[0,0];
 };
 const [minX,maxX]=axis(stage.left,stage.right,pet.left,pet.right,origin.x),[minY,maxY]=axis(stage.top,stage.bottom,pet.top,pet.bottom,origin.y);
 return {minX,maxX,minY,maxY};
}
export function petHabitatOffset(origin,dx,dy,bounds){
 if(!bounds||![origin?.x,origin?.y,dx,dy,bounds.minX,bounds.maxX,bounds.minY,bounds.maxY].every(Number.isFinite))return {x:0,y:0};
 return {x:clamp(origin.x+dx,bounds.minX,bounds.maxX),y:clamp(origin.y+dy,bounds.minY,bounds.maxY)};
}

// Birds and other flyers may briefly perch on an exposed top rim. A bat
// uniquely hangs under a top dock. Stay in the same clear flight rectangle
// except for the 10px protective padding at the docking contact point.
export function petRoostPlacement(dock,edge,area,viewport,obstacles=[],kind){
 if(!canFly(kind)||!rect(dock)||!rect(area)||!viewport)return null;
 const hang=kind==="bat"&&edge==="top",pose=hang?"hang":kind==="butterfly"?"alight":"perch";
 const y=hang?Math.ceil(dock.bottom):Math.floor(dock.top-PET_SIZE);
 if(y<Math.max(0,area.top-11)||y+PET_SIZE>Math.min(viewport.height,area.bottom+11))return null;
 // The closest edge of the selected safe area must actually face this rim.
 if(hang&&Math.abs(area.top-dock.bottom)>12)return null;
 if(!hang&&Math.abs(area.bottom-dock.top)>12)return null;
 const left=Math.ceil(Math.max(dock.left,area.left,2)),right=Math.floor(Math.min(dock.right-PET_SIZE,area.right-PET_SIZE,viewport.width-PET_SIZE-2));
 if(left>right)return null;
 const center=Math.round((left+right)/2),candidates=[center,left,right,Math.round((left+center)/2),Math.round((center+right)/2)];
 for(const x of candidates){
  const target={left:x,top:y,right:x+PET_SIZE,bottom:y+PET_SIZE};
  if([dock,...obstacles].filter(rect).some(o=>overlap(o,target)))continue;
  return {x:x-area.left,y:y-area.top,pose,worldX:x,worldY:y};
 }
 return null;
}
