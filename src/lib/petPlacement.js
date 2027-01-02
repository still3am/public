import {PET_SIZE,petRunway} from "./publicPet.js";
export const FLYING_PETS=Object.freeze(["owl","dragon","songbird","bat","butterfly","phoenix","griffin"]);
export const canFly=kind=>FLYING_PETS.includes(kind);
export const BALLOON_INSET=72;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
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
  const pad=balloon?18:7,b={left:o.left-pad,top:o.top-pad,right:o.right+pad,bottom:o.bottom+pad};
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
  const inset=balloon?BALLOON_INSET:0,travelX=Math.max(0,width(area)-PET_SIZE),travelY=Math.max(0,Math.min(balloon?height(area):420,height(area)-PET_SIZE-inset));
  return {x:area.left,y:area.top+inset,travel:travelX,travelX,travelY,vertical:false,angle:0,dockEdge:edge,motion};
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
export const FLIGHT_ROUTE=Object.freeze([[0,.08,.48],[.18,.27,.12],[.36,.67,.02],[.5,.92,.28],[.68,.82,.76],[.84,.34,.9],[1,.08,.48]]);
export function petFlightProject(x,y,travelX,travelY,seconds){
 const X=Math.max(0,travelX||0),Y=Math.max(0,travelY||0);x=clamp(Number.isFinite(x)?x:0,0,X);y=clamp(Number.isFinite(y)?y:0,0,Y);
 let best=null;
 for(let i=1;i<FLIGHT_ROUTE.length;i++){
  const [a,ax,ay]=FLIGHT_ROUTE[i-1],[b,bx,by]=FLIGHT_ROUTE[i],dx=(bx-ax)*X,dy=(by-ay)*Y,px=ax*X,py=ay*Y,den=dx*dx+dy*dy;
  const t=den?clamp(((x-px)*dx+(y-py)*dy)/den,0,1):0,nx=px+t*dx,ny=py+t*dy,dist=(x-nx)**2+(y-ny)**2;
  if(!best||dist<best.dist)best={x:nx,y:ny,dist,delay:-(a+(b-a)*t)*seconds,direction:dx<0?-1:1};
 }
 return best;
}

// Direct finger tracking throughout the measured clear rectangle. The path
// projection is only used to determine a smooth departure after dropping.
export function petFlightFreePosition(x,y,travelX,travelY){return {x:clamp(Number.isFinite(x)?x:0,0,Math.max(0,travelX||0)),y:clamp(Number.isFinite(y)?y:0,0,Math.max(0,travelY||0))};}
