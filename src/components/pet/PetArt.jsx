import React,{useId} from "react";
import {petTraits,legacyPetSeed} from "@/lib/publicPet";
// Original 32-bit pixel-inspired animals. Each hatching seed determines a
// stable fur palette, eye colors, markings, ears, tail and micro-accessory.
function Pixels({coords,fill,opacity=1}){return <g fill={fill} opacity={opacity}>{coords.map(([x,y,w=1,h=1],i)=><rect key={i} x={x} y={y} width={w} height={h}/>)}</g>}
export function PetArt({kind="cat",seed=legacyPetSeed(kind),className=""}){
 const t=petTraits(kind,seed),rabbit=kind==="rabbit",fox=kind==="fox",orbit=kind==="orbit";
 const head=orbit?"M24 8H34V10H40V15H44V29H41V33H19V30H15V17H19V12H24Z":rabbit?"M22 16H37V18H42V22H44V33H40V36H22V34H17V22H20V18H22Z":fox?"M19 7H23V10H26V14H35V11H39V6H43V10H44V24H46V29H42V33H36V36H24V34H19V30H15V20H18Z":"M18 6H21V8H24V11H27V14H35V11H38V8H42V6H44V21H46V30H43V34H39V36H23V34H18V31H15V21H18Z";
 return <svg className={"public-pet-art "+className} viewBox="0 0 56 48" shapeRendering="crispEdges" aria-hidden="true">
  <rect x="12" y="44" width="33" height="2" rx=".5" fill="#111827" opacity=".19"/>
  <g className="pet-cat">
   {!orbit&&<g className="pet-tail">{rabbit?<><path d="M5 29H8V26H13V28H16V36H13V38H7V35H5Z" fill="#151925"/><path d="M7 29H12V31H14V35H8V34H7Z" fill={t.cream}/><rect x="8" y="29" width="3" height="2" fill={t.light}/></>:fox?<><path d="M4 22H8V19H14V21H18V27H21V32H19V37H12V40H5V36H3V28H4Z" fill="#151925"/><path d="M6 24H9V21H13V23H16V29H19V33H15V36H9V38H6V34H5V28H6Z" fill={t.fur}/><path d="M5 25H8V22H12V25H14V29H10V31H6Z" fill={t.cream}/></>:<><path d={t.tail===0?"M12 34H5V31H2V20H5V17H8V19H10V24H8V28H15V33Z":t.tail===1?"M14 34H6V31H3V25H5V21H8V23H10V27H14Z":"M13 35H5V32H2V25H5V23H8V26H7V30H14Z"} fill="#151925"/><path d="M6 25H8V29H14V32H6V30H4V21H6Z" fill={t.fur}/><rect x="4" y="21" width="2" height="4" fill={t.light}/></>}</g>}
   <path d="M14 25H18V22H30V25H34V31H39V37H36V42H29V43H17V41H10V37H8V31H11V27H14Z" fill="#151925"/>
   <path d="M14 27H19V24H29V27H32V32H37V37H34V40H28V41H17V39H12V36H10V32H13Z" fill={t.fur}/>
   <path d="M14 28H24V30H19V32H11V31Z" fill={t.light}/><path d="M12 36H18V39H29V40H17V39H12Z" fill={t.shade}/>
   {/* Coat texture encodes a large stable visual signature without an ID label. */}
   <g opacity=".68">{t.marks.map(m=><rect key={m.x+":"+m.y} x={12+m.x} y={31+m.y} width="1" height="1" fill={m.bright?t.light:t.shade}/>)}</g>
   <g className="pet-paw pet-paw-back"><path d="M12 37H20V43H17V44H12V42H10V39H12Z" fill="#151925"/><path d="M13 38H18V42H12V40Z" fill={t.cream}/></g>
   <g className="pet-paw pet-paw-front"><path d="M31 36H39V38H41V42H39V44H32V42H30V38Z" fill="#151925"/><path d="M32 38H38V42H32Z" fill={t.cream}/></g>
   {rabbit&&<g><path d={t.ear===0?"M19 17H17V6H19V2H23V4H26V17H32V5H34V1H38V3H42V15H39V19Z":"M18 18H16V7H18V3H23V6H25V17H33V8H35V3H40V6H43V17H40V19Z"} fill="#151925"/><path d="M19 7H23V17H19ZM35 6H39V17H35Z" fill={t.cream}/><path d="M20 7H22V15H20ZM36 6H38V15H36Z" fill={t.light}/></g>}
   <path d={head} fill="#151925"/>
   <path d={head} fill={t.fur} transform="translate(30 25) scale(.91 .90) translate(-30 -25)"/>
   {!rabbit&&!orbit&&<Pixels fill={t.light} coords={[[20,9,2,7],[22,12,3,4],[40,9,2,7],[37,12,3,4]]}/>}
   <Pixels fill={t.light} coords={[[21,17,14,2],[19,19,4,2],[18,21,2,5],[22,36,12,1]]}/>
   <Pixels fill={t.shade} coords={[[43,22,2,7],[39,30,3,3],[23,33,15,2],[19,30,3,2]]}/>
   {fox&&<path d="M18 25H24V27H29V31H35V27H40V25H43V30H39V33H35V35H26V33H21V30H18Z" fill={t.cream}/>}
   {t.face===0?<Pixels fill={t.cream} opacity=".8" coords={[[30,15,2,4],[29,19,4,2]]}/>:t.face===1?<Pixels fill={t.shade} coords={[[21,17,4,2],[23,19,2,2],[37,17,4,2],[37,19,2,2]]}/>:t.face===2?<Pixels fill={t.cream} coords={[[19,29,3,2],[40,29,3,2]]}/>:<Pixels fill={t.light} coords={[[24,15,2,2],[34,15,2,2],[29,16,3,2]]}/>}
   <g className="pet-eyes">
    <rect x="22" y="23" width="7" height="7" fill="#171b25"/><rect x="34" y="23" width="7" height="7" fill="#171b25"/>
    <rect x="23" y="24" width="5" height="5" fill={t.eye}/><rect x="35" y="24" width="5" height="5" fill={t.otherEye}/>
    <rect x="25" y="25" width="2" height="4" fill="#171b25"/><rect x="37" y="25" width="2" height="4" fill="#171b25"/>
    <rect x="23" y="24" width="2" height="2" fill="#fff"/><rect x="35" y="24" width="2" height="2" fill="#fff"/>
   </g>
   <Pixels fill="#eab6b8" coords={[[30,30,3,2]]}/><Pixels fill="#2b2932" coords={[[31,32,1,2],[29,34,2,1],[32,34,2,1]]}/>
   {t.accessory===0?<Pixels fill={t.eye} coords={[[26,37,9,2],[29,39,3,2]]}/>:t.accessory===1?<Pixels fill={t.eye} coords={[[34,15,3,1],[35,14,1,3]]}/>:t.accessory===2?<Pixels fill={t.cream} coords={[[44,16,2,2],[46,13,1,4],[44,14,5,1]]}/>:t.accessory===3?<Pixels fill={t.otherEye} coords={[[20,31,2,1],[42,31,2,1]]}/>:null}
   {orbit&&<Pixels fill={t.eye} coords={[[43,8,2,4],[41,10,6,1]]}/>}
  </g>
 </svg>;
}
export function EggArt({kind="cat",className=""}){
 const id=useId(),colors=kind==="rabbit"?["#fff4ef","#d3a3b5"]:kind==="fox"?["#ffead5","#d88961"]:kind==="orbit"?["#e6f8ff","#82b1ef"]:["#d9e9e3","#61717c"];
 return <svg className={className} viewBox="0 0 64 76" aria-hidden="true" fill="none">
 <defs><radialGradient id={id} cx=".28" cy=".18" r=".95"><stop stopColor={colors[0]}/><stop offset=".57" stopColor={colors[1]}/><stop offset="1" stopColor="#29333e"/></radialGradient></defs>
 <ellipse cx="31.5" cy="69" rx="22" ry="4" fill="#070b15" opacity=".21"/>
 <path d="M32 4C19 4 7 27 7 43c0 15 11 25 25 25s25-10 25-25C57 27 45 4 32 4Z" fill={"url(#"+id+")"} stroke="#ffffff" strokeOpacity=".7" strokeWidth="1.2"/>
 <path d="M13 36 24 31l7 9 7-10 15 5" stroke="#31434e" strokeOpacity=".85" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"/>
 <path d="M13 35 24 30l7 9 7-10 15 5" stroke="#fff" strokeOpacity=".6" strokeWidth=".7" strokeLinejoin="round"/>
 <path d="M17 26c1-7 5-12 8-15" stroke="#fff" opacity=".65" strokeWidth="3.3" strokeLinecap="round"/>
 <path d="m43 46 1.5 5.5 5.7 1.7-5.7 1.5-1.5 5.8-1.8-5.8-5.4-1.5 5.4-1.7Z" fill="#eff8d7" opacity=".9"/>
 <path d="M14 48c3 13 15 18 27 15" stroke="#fff" strokeOpacity=".28" strokeWidth="1.3" strokeLinecap="round"/>
 </svg>;
}
