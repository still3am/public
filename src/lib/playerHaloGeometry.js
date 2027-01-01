// The rounded optical rim is a real perimeter, not an angle approximation.
const finite=n=>typeof n==="number"&&Number.isFinite(n);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export function playerHaloPath(width,height,radius,inset=1.5){
 if(!finite(width)||!finite(height)||width<=inset*2||height<=inset*2)return "";
 const l=inset,t=inset,r=width-inset,b=height-inset,c=width/2;
 const rr=clamp((finite(radius)?radius:24)-inset,0,Math.min((r-l)/2,(b-t)/2));
 const p=n=>Number(n.toFixed(3));
 const arc=(x,y)=>rr>0?`A ${p(rr)} ${p(rr)} 0 0 1 ${p(x)} ${p(y)}`:`L ${p(x)} ${p(y)}`;
 return `M ${p(c)} ${p(t)} H ${p(r-rr)} ${arc(r,t+rr)} V ${p(b-rr)} ${arc(r-rr,b)} H ${p(l+rr)} ${arc(l,b-rr)} V ${p(t+rr)} ${arc(l+rr,t)} H ${p(c)} Z`;
}
export function playerHaloProgress(position,duration){
 if(!finite(position)||!finite(duration)||duration<=0)return {percent:0,head:0,headOffset:0,known:false};
 const percent=clamp(position/duration*100,0,100);
 // The head cannot extend past the played segment, including the first beat.
 const head=Math.min(.8,percent);
 return {percent,head,headOffset:-(percent-head),known:true};
}
export function playerHaloShouldEase(previous,current){
 return !!previous&&previous.trackId===current.trackId&&current.playing&&previous.playing&&
 finite(previous.position)&&finite(current.position)&&finite(current.duration)&&current.duration>0&&
 previous.duration===current.duration&&current.position>=previous.position&&current.position-previous.position<=1.25;
}
export function haloTime(seconds){
 const s=Math.max(0,Math.floor(finite(seconds)?seconds:0));
 const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),rest=String(s%60).padStart(2,"0");
 return h?h+":"+String(m).padStart(2,"0")+":"+rest:m+":"+rest;
}

// Bloom stays behind the true clock. It never paints an unplayed section.
export function playerHaloTrail(percent){
 const played=finite(percent)?clamp(percent,0,100):0;
 const length=Math.min(7.5,played),core=Math.min(2.2,played);
 return {length,offset:-(played-length),core,coreOffset:-(played-core),visible:played>0&&played<100};
}

// The artwork's existing Flow palette, without accepting arbitrary CSS values.
export function playerHaloCoverStyle(palette){
 const colors=(Array.isArray(palette)?palette:[]).flatMap(value=>{
  if(typeof value!=="string")return [];
  const hex=/^#([0-9a-f]{6})$/i.exec(value),rgb=/^rgb\(\s*(\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})\s*\)$/.exec(value);
  const channels=hex?[0,2,4].map(i=>parseInt(hex[1].slice(i,i+2),16)):rgb?rgb.slice(1).map(Number):[];
  return channels.length===3&&channels.every(n=>n>=0&&n<=255)&&Math.max(...channels)-Math.min(...channels)>=24&&Math.max(...channels)>25?[channels]:[];
 });
 if(!colors.length)return undefined;
 const [a,b=a,c=b]=colors;
 const tint=(rgb,target,f)=>"rgb("+rgb.map(n=>Math.round(n+(target-n)*f)).join(", ")+")";
 return {
  "--player-halo-art-start":tint(a,255,.43),"--player-halo-art-middle":tint(b,255,.28),"--player-halo-art-end":tint(c,255,.34),"--player-halo-art-tip":tint(a,255,.65),"--player-halo-art-bloom":tint(a,255,.13),
  "--player-halo-art-light-start":tint(a,0,.36),"--player-halo-art-light-middle":tint(b,0,.37),"--player-halo-art-light-end":tint(c,0,.38),"--player-halo-art-light-tip":tint(a,0,.23)
 };
}
