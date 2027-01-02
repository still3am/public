import React,{useId} from "react";
import {PET_ATLAS_URL,PET_ATLAS_SIZE,PET_CELL,spritePose,spriteColorDesign,ledMatrix} from "@/lib/petSprite";
const rows=["idle","walk","sleep"];
export default function DigitalPetSprite({kind,seed,className="",onError}){
 const id=useId(),design=spriteColorDesign(kind,seed),url=(value)=>`url(#${id}-${value})`;
 const poses=rows.map((name,row)=>({name,...spritePose(kind,row)}));
 return <svg className={"public-pet-art public-digital-pet "+className} viewBox={`0 0 ${PET_CELL} ${PET_CELL}`} aria-hidden="true" overflow="visible">
  <defs>
   <clipPath id={id+"-cell"}><rect width={PET_CELL} height={PET_CELL}/></clipPath>
   <filter id={id+"-coat"} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={design.matrix}/></filter>
   <filter id={id+"-eye0"} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={ledMatrix(design.eye)}/></filter>
   <filter id={id+"-eye1"} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={ledMatrix(design.otherEye)}/></filter>
   {poses.flatMap((pose,i)=>pose.rects.map((r,j)=><clipPath key={i+":"+j} id={id+"-led"+i+"-"+j}><rect {...r}/></clipPath>))}
  </defs>
  <g className="pet-cat">
   {poses.map((pose,i)=><g key={pose.name} className={"public-digital-pose public-digital-pose-"+pose.name} transform={`translate(${pose.offsetX} ${pose.offsetY})`}>
    <g clipPath={url("cell")}>
     <image href={PET_ATLAS_URL} x={-pose.x} y={-pose.y} width={PET_ATLAS_SIZE} height={PET_ATLAS_SIZE} filter={url("coat")} onError={onError} preserveAspectRatio="none"/>
     {pose.rects.map((r,j)=><g key={j} clipPath={url("led"+i+"-"+j)}><image href={PET_ATLAS_URL} x={-pose.x} y={-pose.y} width={PET_ATLAS_SIZE} height={PET_ATLAS_SIZE} filter={url("eye"+j)} preserveAspectRatio="none"/></g>)}
     <g opacity=".55" transform={`translate(${pose.marks.x} ${pose.marks.y}) rotate(-18)`}>{design.marks.map(m=><rect key={m.x+":"+m.y} x={m.x*3.6} y={m.y*3.6} width={m.bright?2.85:1.6} height={m.bright?2.85:1.6} rx=".7" fill={m.bright?design.eye:design.otherEye} opacity={m.bright ? .9 : .42}/>)}</g>
    </g>
   </g>)}
  </g>
 </svg>;
}
