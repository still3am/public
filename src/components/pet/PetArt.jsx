import React from "react";
// Original PUBLIC mascot: a tiny charcoal cat with chartreuse-gold eyes.
// SVG parts are separated so paws, ears, tail and face can animate independently.
export function PetArt({className=""}){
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
export function EggArt({className=""}){return <svg className={className} viewBox="0 0 52 60" aria-hidden="true" fill="none"><path d="M26 4C14 4 5 24 5 38a21 21 0 1 0 42 0C47 24 38 4 26 4Z" fill="currentColor" fillOpacity=".1" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/><path d="m8 30 11-3 6 7 7-9 12 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M16 19c1-4 4-7 6-8" stroke="currentColor" opacity=".58" strokeWidth="2.8" strokeLinecap="round"/><path d="m35 43-3 4 3 1-1 5 5-7-4-1Z" fill="#bccd76"/></svg>}
