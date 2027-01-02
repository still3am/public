// A lightweight, account-specific companion. No integration or media calls.
export const PET_EVENT="public:pet:change";
export const PET_DEFAULT="Midnight";
export const PET_KINDS=Object.freeze({cat:{name:"Midnight",label:"Cat",accent:"#bfdc91"},rabbit:{name:"Mochi",label:"Rabbit",accent:"#eab4ba"},orbit:{name:"Orbit",label:"Spirit",accent:"#9fcdfc"}});
export const petKey=uid=>typeof uid==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(uid)?"public:pet:v1:"+uid:null;
export function normalizePet(raw){
 try{
  const data=typeof raw==="string"?JSON.parse(raw):raw;
  if(!data||!Object.hasOwn(PET_KINDS,data.kind)||data.hatched!==true)return null;
  return {kind:data.kind,hatched:true,name:(typeof data.name==="string"?data.name.trim().slice(0,24):"")||PET_KINDS[data.kind].name,visible:data.visible!==false};
 }catch{return null;}
}
export function hatchPet(name,kind="cat"){return normalizePet({kind,hatched:true,name,visible:true});}
export const PET_SIZE=44;
const validRect=r=>r&&[r.left,r.right,r.top,r.bottom].every(Number.isFinite)&&r.right>r.left&&r.bottom>r.top;
const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
// A single runway along the exposed dock rim. Obstacles split it into safe
// intervals; use the longest one. No space -> no pet, never block playback.
export function petRunway(dock,edge,viewport,obstacles=[]){
 if(!validRect(dock)||!viewport||![viewport.width,viewport.height].every(Number.isFinite))return null;
 if(!["top","bottom","left","right"].includes(edge))return null;
 const S=PET_SIZE,vertical=edge==="left"||edge==="right",limit=vertical?viewport.height:viewport.width;
 const cross=edge==="bottom"?dock.top-S:edge==="top"?dock.bottom:edge==="left"?dock.right:dock.left-S;
 const crossLimit=vertical?viewport.width:viewport.height;
 if(cross<0||cross+S>crossLimit)return null;
 const start=Math.max(2,vertical?dock.top:dock.left),end=Math.min(limit-2,vertical?dock.bottom:dock.right);
 if(end-start<S)return null;
 let intervals=[[start,end]];
 for(const b of obstacles){
  if(!validRect(b))continue;
  const strip=vertical?{left:cross,right:cross+S,top:start,bottom:end}:{left:start,right:end,top:cross,bottom:cross+S};
  if(!intersects(strip,b))continue;
  const lower=vertical?b.top:b.left,upper=vertical?b.bottom:b.right;
  intervals=intervals.flatMap(([a,z])=>upper<=a||lower>=z?[[a,z]]:[[a,Math.min(z,lower-2)],[Math.max(a,upper+2),z]].filter(([x,y])=>y-x>=S));
 }
 const best=intervals.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))[0];
 if(!best)return null;
 const [a,z]=best;
 return {x:vertical?cross:a,y:vertical?a:cross,travel:Math.max(0,z-a-S),vertical,angle:edge==="top"?180:edge==="left"?90:edge==="right"?-90:0};
}
