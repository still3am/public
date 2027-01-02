import React,{useId,useState} from "react";
import DigitalPetSprite from "./PetSprite";
import {supportedSprite} from "@/lib/petSprite";
import {petTraits,legacyPetSeed} from "@/lib/publicPet";

// Sculpted digital companions. Color, eye shape, coat and markings are
// procedural, so the same species never has to share a fixed illustration.
function Eye({x,y,tone,wide=false,id}){
 return <g transform={`translate(${x} ${y})`}>
  <ellipse rx={wide?5.1:4.5} ry={wide?5.8:4.6} fill="#141b22"/>
  <ellipse rx={wide?4:3.7} ry={wide?4.7:3.8} fill={tone}/>
  <ellipse rx={wide?2.05:1.75} ry={wide?4:3.6} cx=".85" fill="#10151c"/>
  <circle r="1.45" cx="-1.2" cy="-1.7" fill="#fff" opacity=".96"/>
  <circle r=".6" cx="1.7" cy="2.1" fill="#fff" opacity=".62"/>
 </g>;
}
function VectorPetArt({kind="cat",seed=legacyPetSeed(kind),className=""}){
 const id=useId(),t=petTraits(kind,seed),rabbit=kind==="rabbit",fox=kind==="fox",orbit=kind==="orbit";
 const url=name=>`url(#${id}-${name})`;
 const body=rabbit?"M24 44C24 32 35 25 48 29c12 3 18 10 18 19 0 9-8 12-21 12-14 0-21-5-21-16Z":fox?"M20 42C22 30 34 24 50 29c12 4 18 12 16 21-2 8-14 10-28 9-13-1-20-6-18-17Z":"M22 43C24 31 37 25 50 30c11 3 17 11 16 20-1 8-12 10-26 10-13 0-20-6-18-17Z";
 const head=rabbit?"M52 26c7-10 21-11 29-3 7 6 8 16 3 23-5 8-16 10-24 7-11-4-15-16-8-27Z":fox?"M49 29C51 19 61 16 72 20c10 3 16 9 17 17l-13 13c-5 5-15 5-23 0-7-4-9-13-4-21Z":"M49 31C49 22 57 16 68 17c13 1 21 9 20 20-1 11-11 18-25 16-12-2-15-10-14-22Z";
 const tail=t.tail===0?"M26 48C12 53 4 47 5 37c.5-6 5-10 6-8 2 3-3 8-1 12 2 5 9 5 17 2":t.tail===1?"M25 48C13 51 5 44 9 35c3-6 7-5 6-2-2 4-3 8 2 10 2 1 5 1 9 0":"M25 48C15 51 6 49 5 43c-2-6 3-11 5-9 2 2-1 6 2 8 3 3 9 2 14 1";
 return <svg className={"public-pet-art "+className} viewBox="0 0 92 64" aria-hidden="true" fill="none">
  <defs>
   <radialGradient id={id+"-coat"} cx=".3" cy=".16" r=".92"><stop stopColor={t.light}/><stop offset=".4" stopColor={t.fur}/><stop offset="1" stopColor={t.shade}/></radialGradient>
   <linearGradient id={id+"-body"} x1="0" y1="0" x2=".85" y2="1"><stop stopColor={t.light}/><stop offset=".45" stopColor={t.fur}/><stop offset="1" stopColor={t.shade}/></linearGradient>
   <linearGradient id={id+"-ear"} x1="0" y1="0" x2="0" y2="1"><stop stopColor={t.light}/><stop offset=".42" stopColor={t.fur}/><stop offset="1" stopColor={t.shade}/></linearGradient>
   <radialGradient id={id+"-muzzle"} cx=".5" cy=".25" r=".92"><stop stopColor={t.cream}/><stop offset=".85" stopColor={t.light}/><stop offset="1" stopColor={t.fur}/></radialGradient>
   <linearGradient id={id+"-tail"}><stop stopColor={t.light}/><stop offset=".6" stopColor={t.fur}/><stop offset="1" stopColor={t.shade}/></linearGradient>
   <radialGradient id={id+"-shadow"}><stop stopColor="#0a0d16" stopOpacity=".39"/><stop offset="1" stopColor="#0a0d16" stopOpacity="0"/></radialGradient>
   <clipPath id={id+"-coatclip"}><path d={body}/></clipPath>
  </defs>
  <ellipse cx="48" cy="60" rx="38" ry="4.5" fill={url("shadow")}/>
  <g className="pet-cat">
   {orbit?<ellipse cx="46" cy="34" rx="25" ry="26" fill={url("coat")} stroke={t.shade} strokeWidth="1.1"/>:<>
    {rabbit?<g className="pet-tail"><circle cx="23" cy="43" r="9" fill={url("muzzle")} stroke={t.shade} strokeOpacity=".6"/><path d="M19 39q4-5 9-2" stroke="#fff" strokeOpacity=".42" strokeLinecap="round"/></g>:fox?<g className="pet-tail"><path d="M31 45C19 36 15 26 8 28c-9 4-3 17 9 24 9 6 16 2 19-1Z" fill={url("tail")} stroke={t.shade} strokeWidth="1"/><path d="M8 29c-5 2-5 7-1 13 3 4 8 7 12 9l2-6c-7-4-9-10-13-16Z" fill={url("muzzle")} opacity=".96"/></g>:<g className="pet-tail"><path d={tail} stroke={t.shade} strokeWidth="7.3" strokeLinecap="round"/><path d={tail} stroke={url("tail")} strokeWidth="5.8" strokeLinecap="round"/></g>}
    <path d={body} fill={url("body")} stroke={t.shade} strokeWidth="1.1"/>
    <path d="M28 38c5-7 13-9 22-6" stroke="#fff" strokeOpacity=".17" strokeWidth="1.4" strokeLinecap="round"/>
    <g clipPath={url("coatclip")} opacity=".32">{t.marks.map(m=><ellipse key={m.x+":"+m.y} cx={29+m.x*2.7} cy={32+m.y*2.7} rx={m.bright ? .9 : 1.35} ry={m.bright ? .65 : .9} transform={`rotate(-20 ${29+m.x*2.7} ${32+m.y*2.7})`} fill={m.bright?t.light:t.shade}/>)}</g>
    <g className="pet-paw pet-paw-back"><path d="M31 51c-2 3-2 6 0 8 3 2 8 1 12 0 2-1 1-4-2-5l-1-4Z" fill={url("coat")} stroke={t.shade} strokeWidth=".8"/><path d="M33 57h5" stroke={t.light} strokeWidth=".8" strokeLinecap="round"/></g>
    <g className="pet-paw pet-paw-front"><path d="M56 49c-2 5-1 9 3 10 4 1 9 0 11-2 1-2-1-3-5-4l-1-5Z" fill={url("coat")} stroke={t.shade} strokeWidth=".8"/><path d="M61 57h5" stroke={t.light} strokeWidth=".9" strokeLinecap="round"/></g>
    {rabbit?<g><path d={t.ear===0?"M56 28C48 16 48 2 55 1c8-1 10 15 8 25M71 25C69 13 73 0 80 2c7 2 4 19-3 27":"M56 28C48 17 45 7 52 4c8-3 13 11 13 22M72 25C70 12 75 0 82 3c7 3 2 20-4 26"} fill={url("ear")} stroke={t.shade} strokeWidth="1"/><path d="M55 6c-3 6 1 13 4 18M80 7c3 5-1 13-4 18" stroke="#e7a3b3" strokeOpacity=".76" strokeWidth="2.8" strokeLinecap="round"/></g>:<g><path d={fox?"M51 28 46 6c-.3-1.9 1.5-2.7 3-2l16 15M73 19 84 3c1.2-1.6 3-.4 2.8 1.8l-3 24":"M50 29 48 7q0-3 2.4-1.7L65 18M72 18 84 6q2.6-2.5 3 1l-3 22"} fill={url("ear")} stroke={t.shade} strokeWidth="1.05" strokeLinejoin="round"/><path d="m51 9 9 10-7 3Zm33 0-8 10 6 3Z" fill="#ad7688" opacity=".47"/><path d="M50 10l2 10m31-10-2 10" stroke="#fff" strokeOpacity=".25" strokeWidth=".7"/></g>}
   </>}
   <path d={orbit?"M27 23c1-12 9-18 19-18s20 8 24 21c6 17-3 29-24 29-19 0-28-14-19-32Z":head} fill={url("coat")} stroke={t.shade} strokeWidth="1.1"/>
   <path d={orbit?"M31 20c3-8 11-12 18-10":"M53 29c2-7 10-10 17-9"} stroke="white" strokeOpacity=".23" strokeWidth="1.45" strokeLinecap="round"/>
   {!orbit&&<>
    {fox?<path d="M50 36c4-4 10-1 16 3 5 3 10 2 14-2l8 1-13 12c-5 4-14 4-20 0-5-4-6-9-5-14Z" fill={url("muzzle")}/>:<><ellipse cx="67" cy="43" rx="8" ry="6" fill={url("muzzle")} opacity={rabbit ? .84 : .35}/><ellipse cx="77" cy="43" rx="7" ry="6" fill={url("muzzle")} opacity={rabbit?.84:.35}/></>}
    {t.face===0?<path d="M67 19c-2 3-3 6-2 9l5 1 2-9Z" fill={t.cream} opacity=".45"/>:t.face===1?<path d="M56 25q3 4 6 4m14-5q-2 4-5 5" stroke={t.shade} strokeWidth="2.7" opacity=".75" strokeLinecap="round"/>:t.face===2?<path d="M51 34q4-2 6 1m25-2 5 2" stroke={t.cream} strokeWidth="2.8" opacity=".65" strokeLinecap="round"/>:<path d="M61 24q2 2 5 0m4 0q2 2 5 0" stroke={t.light} strokeWidth="1.8" strokeLinecap="round"/>}
   </>}
   <g className="pet-eyes">{orbit?<><Eye x={39} y={32} tone={t.eye} wide/><Eye x={57} y={32} tone={t.otherEye} wide/></>:<><Eye x={61} y={34} tone={t.eye} wide={rabbit}/><Eye x={78} y={34} tone={t.otherEye} wide={rabbit}/></>}</g>
   {orbit?<path d="M43 43q5 4 10 0" stroke={t.shade} strokeWidth="1.7" strokeLinecap="round"/>:<><path d="M69.5 42q4-1.3 7.2.2l-3.4 3.7q-1 .5-1.7-.6Z" fill={fox?"#1b2026":"#d99ba8"}/><path d="M73 46q-2 2.8-5 .8m5-.8q2.5 2.4 5 .3" stroke={t.shade} strokeOpacity=".85" strokeWidth=".8" strokeLinecap="round"/>
    {!rabbit&&<path d="m65 43-11-1m11 3-10 3m24-5 10-1m-10 3 9 3" stroke={t.cream} strokeWidth=".62" strokeOpacity=".66" strokeLinecap="round"/>}</>}
   {t.accessory===0&&!orbit?<><path d="M54 51q7 3 13 1" stroke={t.eye} strokeWidth="1.8" strokeLinecap="round"/><circle cx="62" cy="54" r="1.9" fill={t.otherEye}/></>:t.accessory===1?<circle cx={orbit?57:84} cy={orbit?14:18} r="1.65" fill={t.eye}/>:null}
  </g>
 </svg>;
}
export function PetArt({kind="cat",seed=legacyPetSeed(kind),roost=false,className=""}){
 const [failed,setFailed]=useState(false);
 if(failed||!supportedSprite(kind))return <VectorPetArt kind={kind} seed={seed} className={className}/>;
 return <DigitalPetSprite kind={kind} seed={seed} roost={roost} className={className} onError={()=>setFailed(true)}/>;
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
