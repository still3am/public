import React,{useId} from "react";
import {PET_ATLAS_WIDTH,PET_ATLAS_HEIGHT,PET_CELL,spritePose,spriteColorDesign,ledMatrix} from "@/lib/petSprite";
const rows=["idle","walk","sleep"];
export default function DigitalPetSprite({kind,seed,className="",onError}){
 const id=useId(),design=spriteColorDesign(kind,seed),url=(value)=>`url(#${id}-${value})`;
 const poses=rows.map((name,row)=>({name,...spritePose(kind,row)}));
 return <svg className={"public-pet-art public-digital-pet public-pixel-pet "+className} viewBox={`0 0 ${PET_CELL} ${PET_CELL}`} aria-hidden="true" overflow="hidden" style={{overflow:"hidden",clipPath:"inset(0)"}} shapeRendering="crispEdges">
  <defs>
   {poses.map((pose,i)=><clipPath key={i} id={id+"-cell"+i} clipPathUnits="userSpaceOnUse"><rect x={pose.x} y={pose.y} width={pose.width} height={pose.height}/></clipPath>)}
   <filter id={id+"-coat"} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={design.matrix}/></filter>
   <filter id={id+"-eye0"} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={ledMatrix(design.eye)}/></filter>
   <filter id={id+"-eye1"} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={ledMatrix(design.otherEye)}/></filter>
   {poses.flatMap((pose,i)=>pose.rects.map((r,j)=><clipPath key={i+":"+j} id={id+"-led"+i+"-"+j}>{pose.sheet>=2?<ellipse cx={r.x+r.width/2} cy={r.y+r.height/2} rx={r.width*.44} ry={r.height*.45}/>:<rect {...r}/>}</clipPath>))}
  </defs>
  <g className="pet-cat">
   {poses.map((pose,i)=><g key={pose.name} className={"public-digital-pose public-digital-pose-"+pose.name} transform={`translate(${pose.offsetX} ${pose.offsetY})`}>
    <svg x={pose.x} y={pose.y} width={pose.width} height={pose.height} viewBox={`${pose.x} ${pose.y} ${pose.width} ${pose.height}`} overflow="hidden" style={{overflow:"hidden"}}><g clipPath={url("cell"+i)}>
     <image href={pose.url} x={0} y={0} width={PET_ATLAS_WIDTH} height={PET_ATLAS_HEIGHT} filter={url("coat")} onError={onError} preserveAspectRatio="none"/>
     {pose.rects.map((r,j)=><g key={j} clipPath={url("led"+i+"-"+j)}><image href={pose.url} width={PET_ATLAS_WIDTH} height={PET_ATLAS_HEIGHT} filter={url("eye"+j)} preserveAspectRatio="none"/></g>)}
     <g opacity=".24" transform={`translate(${pose.marks.x} ${pose.marks.y})`}>{design.marks.map(m=><rect key={m.x+":"+m.y} x={m.x*3.6} y={m.y*3.6} width={m.bright ? 2.85 : 1.6} height={m.bright ? 2.85 : 1.6} fill={m.bright?design.eye:design.otherEye} opacity={m.bright ? .9 : .42}/>)}</g>
    </g></svg>
   </g>)}
  </g>
 </svg>;
}
