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

// Blend between adjacent artwork hues in OKLab rather than channel-space RGB.
// Convert back into bounded sRGB for SVG support on mobile browsers.
const linear=n=>{const v=n/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};
const encoded=n=>Math.round(255*clamp(n<=.0031308?12.92*n:1.055*Math.max(0,n)**(1/2.4)-.055,0,1));
function toOKLab(rgb){
 const [r,g,b]=rgb.map(linear);
 const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
 return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
}
function fromOKLab([L,a,b]){
 const l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;
 return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s].map(encoded);
}
const rgbString=rgb=>"rgb("+rgb.join(", ")+")";
const mixArtwork=(a,b,f)=>{const A=toOKLab(a),B=toOKLab(b);return fromOKLab(A.map((n,i)=>n+(B[i]-n)*f));};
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
 const tint=(rgb,target,f)=>rgb.map(n=>Math.round(n+(target-n)*f));
 const tones=(prefix,[start,middle,end])=>({
  [prefix+"start"]:rgbString(start),[prefix+"middle"]:rgbString(middle),[prefix+"end"]:rgbString(end),
  [prefix+"blend-a"]:rgbString(mixArtwork(start,middle,.5)),[prefix+"blend-b"]:rgbString(mixArtwork(middle,end,.5))
 });
 const dark=[tint(a,255,.43),tint(b,255,.28),tint(c,255,.34)];
 const light=[tint(a,0,.36),tint(b,0,.37),tint(c,0,.38)];
 return {
  ...tones("--player-halo-art-",dark),...tones("--player-halo-art-light-",light),
  "--player-halo-art-tip":rgbString(tint(a,255,.65)),"--player-halo-art-bloom":rgbString(tint(a,255,.13)),
  "--player-halo-art-light-tip":rgbString(tint(a,0,.23))
 };
}
