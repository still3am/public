import { createFlowIdentity } from "./flowVariants.js";
// Original, lightweight WebGL surface. No video download or audio graph.
const VERTEX=`
attribute vec2 a_position;
varying vec2 v_uv;
void main(){v_uv=a_position*.5+.5;gl_Position=vec4(a_position,0.,1.);}
`;
const FRAGMENT=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_uv;
uniform float u_time;
uniform float u_aspect;
uniform vec3 u_a;
uniform vec3 u_b;
uniform vec3 u_c;
uniform vec3 u_d;
uniform vec3 u_e;
uniform float u_count;
uniform vec3 u_form;
// Interpolate in linear light so saturated stops keep their luminosity.
vec3 palette(float path){
 float stop=fract(path)*u_count;
 float blend=fract(stop); blend=blend*blend*(3.-2.*blend);
 vec3 a=u_a,b=u_b;
 if(stop>=1.){a=u_b;b=u_c;}
 if(stop>=2.){a=u_c;b=u_count>3.5?u_d:u_a;}
 if(stop>=3.){a=u_d;b=u_count>4.5?u_e:u_a;}
 if(stop>=4.){a=u_e;b=u_a;}
 return sqrt(mix(a*a,b*b,blend));
}

// A moving height surface with a broad curl and smaller folds.
// Surface normals are sampled from this same field, so the light follows its shape.
vec2 curl(vec2 p,float t){
 vec2 center=.15*vec2(sin(t*.16),cos(t*.13));
 vec2 d=p-center;
 float twist=3.5*exp(-dot(d,d)*1.7)+.38*sin(t*.19);
 float c=cos(twist),s=sin(twist);
 vec2 q=mat2(c,-s,s,c)*d;
 // A smaller, counter-rotating curl creates interwoven folds.
 vec2 offset=q-vec2(.34*cos(t*.12),-.29);
 float turn=-1.25*exp(-dot(offset,offset)*4.2);
 float c2=cos(turn),s2=sin(turn);
 return mat2(c2,-s2,s2,c2)*offset+vec2(.34*cos(t*.12),-.29);
}

vec2 formSpace(vec2 p){
 float c=cos(u_form.y),s=sin(u_form.y);
 return mat2(c,-s,s,c)*p*u_form.z;
}
float surface(vec2 p,float t){
 p=formSpace(p);
 vec2 q=curl(p,t);
 float mode=u_form.x;
 float fold;
 if(mode<.5){
  fold=q.x*6.8+q.y*2.5+1.2*sin(q.y*3.2-t*.28);
 }else if(mode<1.5){
  q=p;
  fold=q.y*8.+1.7*sin(q.x*3.+t*.23)+.5*sin(q.x*5.-t*.16);
 }else if(mode<2.5){
  q=p-.13*vec2(cos(t*.16),sin(t*.19));
  fold=length(q)*15.+.8*sin(q.x*4.-t*.25);
 }else if(mode<3.5){
  q=p;
  fold=q.x*5.+q.y*4.+1.8*sin(q.x*3.-q.y*3.+t*.24);
 }else if(mode<4.5){
  q=curl(p*1.24,t*.8);
  fold=q.x*8.5+q.y*3.+1.3*sin(q.y*4.-t*.22);
 }else if(mode<5.5){
  q=p;
  fold=q.x*7.+2.*sin(q.y*4.+t*.26)+.7*sin(q.y*7.-t*.2);
 }else if(mode<6.5){
  q=p;
  fold=2.3*sin(q.x*4.+t*.21)+2.2*cos(q.y*4.5-t*.17)
   +.75*sin((q.x+q.y)*5.+t*.12);
 }else if(mode<7.5){
  q=p+vec2(.48,.36);
  fold=length(q)*13.+1.9*sin(q.x*2.3+t*.19);
 }else if(mode<8.5){
  q=p;
  fold=q.x*5.+q.y*7.+1.5*sin(q.x*2.+q.y*2.-t*.26);
 }else{
  q=p+.035*vec2(cos(t*.19),sin(t*.17));
  float angle=atan(q.y,q.x);
  fold=length(q)*13.+1.2*cos(angle*3.+t*.20)*smoothstep(0.,.2,length(q));
 }
 float broad=.5+.5*sin(fold+t*.22);
 float roll=pow(broad,1.6);
 float underFold=.5+.5*sin(q.y*5.2-q.x*2.8+t*.24);
 return .24*roll+.082*underFold
  +.016*sin(fold*2.0-q.y*3.0+t*.11);
}
void main(){
 float t=u_time;
 vec2 p=(v_uv-.5)*vec2(clamp(u_aspect,.45,2.2),1.);
 // A gentle orbit gives the sculpture changing perspective without a zoom pulse.
 p+=.035*vec2(cos(t*.17),sin(t*.14));
 float h=surface(p,t);
 float epsilon=.003;
 // Reuse the center sample for the normal to keep the richer surface inexpensive.
 float dx=(surface(p+vec2(epsilon,0.),t)-h)/epsilon;
 float dy=(surface(p+vec2(0.,epsilon),t)-h)/epsilon;
 vec3 normal=normalize(vec3(-dx,-dy,1.));
 vec3 light=normalize(vec3(-.48,.65,1.1));
 vec3 view=normalize(vec3(p*.22,1.7));
 float diffuse=max(dot(normal,light),0.);
 float reflection=max(dot(normal,normalize(light+view)),0.);
 float specular=pow(reflection,52.);
 float satin=pow(reflection,9.);
 float fresnel=pow(1.-max(dot(normal,view),0.),3.);
 vec2 q=curl(formSpace(p),t);
 vec3 pigment=palette(q.x*.29+q.y*.24+h*.52+t*.026);
 // Local shadowing preserves the rolled shape even with a single-color palette.
 // Deep valleys and a soft second light separate overlapping, rolled faces.
 float occlusion=mix(.65,1.,smoothstep(.015,.27,h));
 float fill=max(dot(normal,normalize(vec3(.7,-.5,.45))),0.);
 vec3 color=pigment*(.30+.68*diffuse+.19*fill)*occlusion;
 color+=mix(pigment,vec3(1.),.32)*satin*.10;
 color+=mix(pigment,vec3(1.),.72)*specular*.36;
 // A restrained reflected rim separates the front curl from the darker fold beneath.
 color+=mix(pigment,vec3(1.),.24)*fresnel*.16;
 float vignette=1.-.16*smoothstep(.25,1.2,length(p));
 color*=vignette;
 gl_FragColor=vec4(clamp(color,0.,1.),1.);
}

`;
export const DEFAULT=["#334c78","#70528c","#246c75"];
function rgb(value){
 if(/^#[0-9a-f]{6}$/i.test(value||""))return [1,3,5].map(i=>parseInt(value.slice(i,i+2),16)/255);
 const m=/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(value||"");
 return m?m.slice(1).map(n=>Math.min(255,Number(n))/255):null;
}
export function paletteOf(colors){
 const values=[...new Set((colors||[]).filter(c=>rgb(c)))].slice(0,5);
 if(!values.length)return DEFAULT;
 const shade=(color,factor)=>"rgb("+rgb(color).map(v=>Math.round(Math.min(255,v*255*factor))).join(", ")+")";
 return [values[0],values[1]||shade(values[0],.62),values[2]||values[1]||shade(values[0],1.3),...values.slice(3)];
}
export const flowChannels = palette => Array.from({length:5},(_,i)=>rgb(palette[i]||palette[0]));

export function createFlowRenderer(element, identity = createFlowIdentity()) {
 let gl,program,buffer,vertex,fragment;
  const compile=(type,source)=>{
   const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);throw Error("Shader unavailable");}
   return shader;
  };
  try{
   gl=element.getContext("webgl",{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:"low-power",preserveDrawingBuffer:false});
   if(!gl)throw Error("FLOW is unavailable on this device.");
   vertex=compile(gl.VERTEX_SHADER,VERTEX);fragment=compile(gl.FRAGMENT_SHADER,FRAGMENT);
   program=gl.createProgram();gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error("Gradient unavailable");
   gl.useProgram(program);buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
   const position=gl.getAttribLocation(program,"a_position");gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  }catch(error){if(buffer)gl?.deleteBuffer(buffer);if(program)gl?.deleteProgram(program);if(vertex)gl?.deleteShader(vertex);if(fragment)gl?.deleteShader(fragment);throw error;}
  const uniforms=Object.fromEntries(["time","aspect","count","form","a","b","c","d","e"].map(name=>[name,gl.getUniformLocation(program,"u_"+name)]));
 return {
  draw(time, count, colors) {
   gl.viewport(0,0,element.width,element.height);
   gl.uniform1f(uniforms.time,time*identity.rate*identity.direction+identity.phase);
   gl.uniform3f(uniforms.form,identity.variant,identity.rotation,identity.variation);
   gl.uniform1f(uniforms.aspect,element.width/element.height);
   gl.uniform1f(uniforms.count,count);
   ["a","b","c","d","e"].forEach((name,i)=>gl.uniform3fv(uniforms[name],colors[i]));
   gl.drawArrays(gl.TRIANGLES,0,6);
  },
  dispose() {
   gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.deleteShader(vertex);gl.deleteShader(fragment);
  }
 };
}
