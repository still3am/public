// Original, lightweight WebGL surface. No video download or audio graph.
const VERTEX=`
attribute vec2 a_position;
varying vec2 v_uv;
void main(){v_uv=a_position*.5+.5;gl_Position=vec4(a_position,0.,1.);}
`;
const FRAGMENT=`
precision mediump float;
varying vec2 v_uv;
uniform float u_time;
uniform float u_aspect;
uniform vec3 u_a;
uniform vec3 u_b;
uniform vec3 u_c;
uniform vec3 u_d;
uniform vec3 u_e;
uniform float u_count;
void main(){
 vec2 p=v_uv;
 float t=u_time;
 // Smooth domain warping gives broad, folding ribbons rather than zoom pulses.
 vec2 q=vec2(p.x*min(u_aspect,1.6),p.y);
 q+=.20*vec2(sin(q.y*3.8+t*.43),cos(q.x*3.4-t*.31));
 float wave=sin(q.x*3.2+q.y*2.1+t*.29);
 float fold=sin(q.y*4.1-q.x*1.8-t*.38+wave*.8);
 float ribbon=.5+.5*sin(q.x*2.9+fold*1.7+t*.22);
 vec3 color=mix(u_a,u_b,smoothstep(.12,.88,ribbon));
 float pool=.5+.5*sin(q.y*3.3+wave*1.6-t*.27);
 color=mix(color,u_c,smoothstep(.28,.92,pool)*.88);
 if(u_count>3.5){
  // All stops travel along the same warped ribbon, including the last-to-first blend.
  float ribbonPath=q.x*.60+q.y*.40+wave*.14+fold*.12;
  float stop=fract(ribbonPath+t*.046)*u_count;
  float blend=smoothstep(0.,1.,fract(stop));
  if(stop<1.) color=mix(u_a,u_b,blend);
  else if(stop<2.) color=mix(u_b,u_c,blend);
  else if(stop<3.) color=mix(u_c,u_d,blend);
  else if(stop<4.) color=mix(u_d,u_count>4.5?u_e:u_a,blend);
  else color=mix(u_e,u_a,blend);
 }
 float light=.90+.10*sin(q.x*2.0+q.y*2.6+fold);
 color*=light;
 gl_FragColor=vec4(color,1.);
}
`;
// MELODY's ribbons share the same palette and clock as the rest of Public Flow.
const MELODY_FRAGMENT = `
precision mediump float;
varying vec2 v_uv;
uniform float u_time;
uniform float u_aspect;
uniform float u_energy;
uniform vec3 u_a;
uniform vec3 u_b;
uniform vec3 u_c;
uniform vec3 u_d;
uniform vec3 u_e;

vec3 spectrum(float path) {
  float stop = fract(path) * 5.0;
  float blend = smoothstep(0.0, 1.0, fract(stop));
  if (stop < 1.0) return mix(u_a, u_b, blend);
  if (stop < 2.0) return mix(u_b, u_c, blend);
  if (stop < 3.0) return mix(u_c, u_d, blend);
  if (stop < 4.0) return mix(u_d, u_e, blend);
  return mix(u_e, u_a, blend);
}

void main() {
  vec2 p = v_uv;
  float t = u_time;
  float x = (p.x - 0.5) * clamp(u_aspect, 0.65, 1.65);
  float drift = sin(x * 4.1 + t * 0.85) * 0.12;
  float fold = sin(x * 7.0 - t * 0.52 + p.y * 1.6) * 0.06;
  float mainLine = 0.51 + drift + fold + x * 0.28;
  float upperLine = mainLine + 0.20 + sin(x * 5.0 + t * 0.35) * 0.08;
  float lowerLine = mainLine - 0.19 - cos(x * 4.0 - t * 0.48) * 0.10;
  float mainDistance = abs(p.y - mainLine);
  float upperDistance = abs(p.y - upperLine);
  float lowerDistance = abs(p.y - lowerLine);
  float path = x * 0.64 + p.y * 0.44 + t * 0.09;
  vec3 front = spectrum(path);
  vec3 upper = spectrum(path + 0.31);
  vec3 lower = spectrum(path + 0.62);
  vec3 color = mix(vec3(0.025, 0.028, 0.055), spectrum(path + 0.16), 0.28);
  color += upper * exp(-upperDistance * 8.0) * 0.57;
  color += lower * exp(-lowerDistance * 9.0) * 0.64;
  color += front * exp(-mainDistance * 10.0) * 0.8;
  float crest = exp(-mainDistance * 37.0) * (0.60 + sin(x * 8.0 - t * 1.4) * 0.23);
  color += mix(front, vec3(0.91, 0.98, 1.0), 0.48) * crest * u_energy;
  float rim = min(min(p.x, 1.0 - p.x), min(p.y, 1.0 - p.y));
  color += spectrum(path + 0.35) * exp(-rim * 19.0) * u_energy * 0.66;
  gl_FragColor = vec4(1.0 - exp(-color * (1.15 + u_energy * 0.40)), 1.0);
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

export function createFlowRenderer(element, variant) {
 let gl,program,buffer,vertex,fragment;
  const compile=(type,source)=>{
   const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);throw Error("Shader unavailable");}
   return shader;
  };
  try{
   gl=element.getContext("webgl",{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:"low-power",preserveDrawingBuffer:false});
   if(!gl)throw Error("FLOW is unavailable on this device.");
   vertex=compile(gl.VERTEX_SHADER,VERTEX);fragment=compile(gl.FRAGMENT_SHADER,variant === "melody" ? MELODY_FRAGMENT : FRAGMENT);
   program=gl.createProgram();gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error("Gradient unavailable");
   gl.useProgram(program);buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
   const position=gl.getAttribLocation(program,"a_position");gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  }catch(error){if(buffer)gl?.deleteBuffer(buffer);if(program)gl?.deleteProgram(program);if(vertex)gl?.deleteShader(vertex);if(fragment)gl?.deleteShader(fragment);throw error;}
  const uniforms=Object.fromEntries(["time","aspect","count","energy","a","b","c","d","e"].map(name=>[name,gl.getUniformLocation(program,"u_"+name)]));
 return {
  draw(time, count, colors, energy = 0.5) {
   gl.viewport(0,0,element.width,element.height);
   gl.uniform1f(uniforms.time,time);
   gl.uniform1f(uniforms.aspect,element.width/element.height);
   gl.uniform1f(uniforms.count,count);
   gl.uniform1f(uniforms.energy,energy);
   ["a","b","c","d","e"].forEach((name,i)=>gl.uniform3fv(uniforms[name],colors[i]));
   gl.drawArrays(gl.TRIANGLES,0,6);
  },
  dispose() {
   gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.deleteShader(vertex);gl.deleteShader(fragment);
  }
 };
}
