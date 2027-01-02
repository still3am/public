import React,{useEffect,useRef,useState} from "react";
import {PET_CELL,spritePose,spriteColorDesign,spriteFrameGeometry,colorizeSpriteFrame,spriteRoostPose} from "@/lib/petSprite";
const rows=["idle","walk","sleep"],atlases=new Map(),frames=new Map();
const memo=(map,key,limit,make)=>{
 if(map.has(key)){const value=map.get(key);map.delete(key);map.set(key,value);return value;}
 const value=make();map.set(key,value);while(map.size>limit)map.delete(map.keys().next().value);
 value.catch(()=>{if(map.get(key)===value)map.delete(key);});return value;
};
function decode(url,anonymous){
 return new Promise((resolve,reject)=>{
  const image=new Image();if(anonymous)image.crossOrigin="anonymous";
  image.onload=()=>resolve(image);image.onerror=()=>reject(new Error("Pet art could not load"));image.src=url;
 });
}
const loadAtlas=url=>memo(atlases,url,3,()=>decode(url,true).catch(()=>decode(url,false)));
async function renderFrames(kind,seed,poses){
 const design=spriteColorDesign(kind,seed);
 const image=await loadAtlas(poses[0].url);
 return poses.map(pose=>{
  const frame=document.createElement("canvas");frame.width=frame.height=PET_CELL;
  const ctx=frame.getContext("2d",{willReadFrequently:true});if(!ctx)throw new Error("Pet canvas unavailable");
  const g=spriteFrameGeometry(pose);ctx.imageSmoothingEnabled=false;
  ctx.drawImage(image,g.sx,g.sy,g.sw,g.sh,g.dx,g.dy,g.dw,g.dh);
  try{const pixels=ctx.getImageData(0,0,PET_CELL,PET_CELL);colorizeSpriteFrame(pixels.data,pose,design);ctx.putImageData(pixels,0,0);}catch(error){if(error?.name!=="SecurityError")throw error;}
  return frame;
 });
}
function prepareFrames(kind,seed){return memo(frames,kind+":"+seed,6,()=>renderFrames(kind,seed,rows.map((_,i)=>spritePose(kind,i))));}
function prepareRoostFrames(kind,seed){const first=spriteRoostPose(kind,0);if(!first)return Promise.resolve(null);return memo(frames,"roost:"+kind+":"+seed,6,()=>renderFrames(kind,seed,[first,spriteRoostPose(kind,1)]));}
export const preloadRoostPet=(kind,seed)=>prepareRoostFrames(kind,seed).then(()=>undefined);
export const preloadDigitalPet=(kind,seed)=>prepareFrames(kind,seed).then(()=>undefined);
export default function DigitalPetSprite({kind,seed,roost=false,className="",onError}){
 const canvases=useRef([]),roostCanvases=useRef([]),[roostReady,setRoostReady]=useState(false),callback=useRef(onError);callback.current=onError;
 useEffect(()=>{
  let active=true;
  for(const canvas of canvases.current){const ctx=canvas?.getContext("2d");ctx?.clearRect(0,0,PET_CELL,PET_CELL);}
  prepareFrames(kind,seed).then(bitmaps=>{
   if(!active)return;
   bitmaps.forEach((bitmap,i)=>{const canvas=canvases.current[i],ctx=canvas?.getContext("2d");if(!ctx)return;ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,PET_CELL,PET_CELL);ctx.drawImage(bitmap,0,0);});
  }).catch(()=>{if(active)callback.current?.();});
  return()=>{active=false;};
 },[kind,seed]);
 useEffect(()=>{
  let active=true;setRoostReady(false);if(!roost)return;
  prepareRoostFrames(kind,seed).then(bitmaps=>{if(!active||!bitmaps)return;bitmaps.forEach((bitmap,i)=>{const ctx=roostCanvases.current[i]?.getContext("2d");if(ctx){ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,PET_CELL,PET_CELL);ctx.drawImage(bitmap,0,0);}});setRoostReady(true);}).catch(()=>{});
  return()=>{active=false;};
 },[kind,seed,roost]);
 return <span className={"public-pet-art public-digital-pet public-pixel-pet public-raster-pet "+className} data-roost-art={roostReady?"ready":"fallback"} aria-hidden="true">
  <span className="pet-cat">
   {rows.map((name,i)=><canvas key={name} ref={el=>{canvases.current[i]=el;}} width={PET_CELL} height={PET_CELL} className={"public-digital-pose public-digital-pose-"+name}/>)}
   {roost&&[0,1].map(i=><canvas key={"roost"+i} ref={el=>{roostCanvases.current[i]=el;}} width={PET_CELL} height={PET_CELL} className={"public-digital-pose public-roost-pose public-roost-pose-"+i}/>)}
  </span>
 </span>;
}
