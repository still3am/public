import React, {useId} from "react";
// Original PUBLIC mascot: a tiny charcoal cat with chartreuse-gold eyes.
// SVG parts are separated so paws, ears, tail and face can animate independently.
function CatArt({className=""}){
 return <svg className={"public-pet-art "+className} viewBox="0 0 56 48" aria-hidden="true" fill="none">
  <ellipse className="pet-shadow" cx="28" cy="44" rx="17" ry="2.6" fill="#080a10" opacity=".23"/>
  <g className="pet-cat">
   <path className="pet-tail" d="M15 33C5 33 3 27 5 22c1.6-4 4.6-3 5-1 .4 2-2 4-.5 6.3 1.6 2.5 4.8 3.1 9 1.3" stroke="#181c23" strokeWidth="5.5" strokeLinecap="round"/>
   <path d="M14 30c0-8 7-13 14-13 10 0 15 7 15 15 0 7-5 10-15 10-8 0-14-3-14-12Z" fill="#222631" stroke="#0d1015" strokeWidth="1.2"/>
   <g className="pet-paw pet-paw-back"><path d="M17 37v4.5c0 2 6.5 2 7 0V37" fill="#191d25"/></g>
   <g className="pet-paw pet-paw-front"><path d="M34 36v5.5c0 2 6.5 2 7 0V36" fill="#191d25"/></g>
   <path d="M18 20 17 5q0-3 2-2l10 8q6-2 11 0l9-8q2-1 2 2l-1 15q4 5 3 11c-1 8-8 12-19 12s-18-4-19-12q-1-6 3-11Z" fill="#232833" stroke="#101319" strokeWidth="1.3" strokeLinejoin="round"/>
   <path d="m20 7 6 7-6 3Zm27 0-6 7 6 3Z" fill="#82718b" opacity=".63"/>
   <path d="M18 21q5-5 14-6" stroke="#505968" strokeWidth="1.5" strokeLinecap="round" opacity=".55"/>
   <g className="pet-eyes"><ellipse cx="26.5" cy="26" rx="5.3" ry="5.7" fill="#c5e77b"/><ellipse cx="42" cy="26" rx="5.3" ry="5.7" fill="#dce980"/><ellipse cx="27.4" cy="26" rx="2.3" ry="4.2" fill="#101a15"/><ellipse cx="42.8" cy="26" rx="2.3" ry="4.2" fill="#101a15"/><circle cx="25.5" cy="23.9" r="1.2" fill="#fff"/><circle cx="41.1" cy="23.9" r="1.2" fill="#fff"/></g>
   <path d="M32 32q2-1 4 0l-2 2Z" fill="#e5a6b5"/><path d="M34 34q-2 2-4 1m4-1q2 2 4 1" stroke="#d6d7dd" strokeWidth=".8" strokeLinecap="round"/>
   <path d="M20 33h-6m7 2-6 2m32-4h6m-7 2 6 2" stroke="#9da5b2" strokeWidth=".85" strokeLinecap="round" opacity=".8"/>
  </g>
 </svg>;
}
function RabbitArt({className=""}){
 const id=useId();
 return <svg className={"public-pet-art "+className} viewBox="0 0 56 48" aria-hidden="true">
  <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff5e7"/><stop offset="1" stopColor="#dcd1d2"/></linearGradient></defs>
  <ellipse cx="28" cy="45" rx="18" ry="2.5" fill="#080a10" opacity=".18"/>
  <g className="pet-cat">
   <circle className="pet-tail" cx="11" cy="34" r="6" fill="#f8e9dd" stroke="#baa9ab" strokeWidth=".85"/>
   <ellipse cx="28" cy="35" rx="16" ry="10" fill="#e3d5d4" stroke="#bfaeae" strokeWidth="1"/>
   <g className="pet-paw pet-paw-back"><ellipse cx="20" cy="42" rx="5" ry="2.8" fill="#cbbabd"/></g><g className="pet-paw pet-paw-front"><ellipse cx="38" cy="42" rx="5" ry="2.8" fill="#cbbabd"/></g>
   <path d="M22 20C15 15 14 3 20 1c6-1 8 10 8 18M35 19c0-10 3-19 9-18 6 2 3 15-4 20" fill="#f9e8de" stroke="#c2b0b1" strokeWidth="1.1"/>
   <path d="M21 5q-3 6 4 13m18-13q3 6-4 13" stroke="#e7afb9" strokeWidth="3" strokeLinecap="round"/>
   <ellipse cx="32" cy="28" rx="19" ry="15" fill={"url(#"+id+")"} stroke="#bca8a9" strokeWidth="1.2"/>
   <g className="pet-eyes"><ellipse cx="25" cy="27" rx="3.6" ry="4.3" fill="#4a3740"/><ellipse cx="40" cy="27" rx="3.6" ry="4.3" fill="#4a3740"/><circle cx="24" cy="25.5" r="1.1" fill="#fff"/><circle cx="39" cy="25.5" r="1.1" fill="#fff"/></g>
   <ellipse cx="20" cy="33" rx="3.4" ry="1.8" fill="#efb6bc" opacity=".8"/><ellipse cx="45" cy="33" rx="3.4" ry="1.8" fill="#efb6bc" opacity=".8"/>
   <path d="m30 32 5 .1-2.5 2.5Z" fill="#bd7b8b"/><path d="M32.5 34.5q-2 3-5 .8m5-.8q2 3 5 .8" fill="none" stroke="#8b6870" strokeWidth=".8" strokeLinecap="round"/>
  </g>
 </svg>;
}
function OrbitArt({className=""}){
 const id=useId();
 return <svg className={"public-pet-art "+className} viewBox="0 0 56 48" aria-hidden="true"><defs><radialGradient id={id} cx=".25" cy=".18" r=".9"><stop stopColor="#eef8ff"/><stop offset=".58" stopColor="#a6d7ff"/><stop offset="1" stopColor="#6f95d9"/></radialGradient></defs>
  <ellipse cx="28" cy="44" rx="15" ry="2" opacity=".2" fill="#0c1328"/>
  <g className="pet-cat">
   <path className="pet-tail" d="M12 29C-1 12 37-1 49 15" fill="none" stroke="#b9d9ff" strokeWidth="1.6" opacity=".75" strokeLinecap="round"/>
   <path d="M28 4c11 0 20 11 20 23S39 43 28 43 8 39 8 27 17 4 28 4Z" fill={"url(#"+id+")"} stroke="#6b90cf" strokeWidth="1.1"/>
   <path d="M15 20c.8-6 7-11 13-12" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="2" strokeLinecap="round"/>
   <path className="pet-paw pet-paw-back" d="M17 41q-4 4-6 0" fill="none" stroke="#8caee8" strokeWidth="4" strokeLinecap="round"/><path className="pet-paw pet-paw-front" d="M38 41q4 4 7 0" fill="none" stroke="#8caee8" strokeWidth="4" strokeLinecap="round"/>
   <g className="pet-eyes"><ellipse cx="22" cy="26" rx="4.6" ry="5.2" fill="#25365f"/><ellipse cx="36" cy="26" rx="4.6" ry="5.2" fill="#25365f"/><circle cx="20.5" cy="24" r="1.4" fill="#fff"/><circle cx="34.5" cy="24" r="1.4" fill="#fff"/></g>
   <path d="M26 33q3 3 6 0" fill="none" stroke="#3e5684" strokeWidth="1.6" strokeLinecap="round"/>
   <path d="m43 7 1.8 3.8 4.2 1-4.2 1.3L43 17l-1.8-3.9-4.2-1.3 4.2-1Z" fill="#fff4c6"/>
  </g>
 </svg>;
}
export function PetArt({kind="cat",className=""}){
 return kind==="rabbit"?<RabbitArt className={className}/>:kind==="orbit"?<OrbitArt className={className}/>:<CatArt className={className}/>;
}
export function EggArt({kind="cat",className=""}){
 const id=useId(),colors=kind==="rabbit"?["#fff4ef","#d3a3b5"]:kind==="orbit"?["#e6f8ff","#82b1ef"]:["#d9e9e3","#61717c"];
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
