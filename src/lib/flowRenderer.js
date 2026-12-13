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
void main(){
 vec2 p=v_uv;
 float t=u_time;
 // Aspect-correct coordinates keep the curls round on tall and wide surfaces.
 vec2 q=(p-.5)*vec2(clamp(u_aspect,.45,2.2),1.);
 vec2 center=.12*vec2(sin(t*.13),cos(t*.11));
 vec2 delta=q-center;
 float radius=length(delta);
 // A continuous rotation field produces swirls without an angular seam.
 float twist=2.8*exp(-radius*radius*2.4)+.28*sin(t*.16+radius*4.);
 float cs=cos(twist),sn=sin(twist);
 q=mat2(cs,-sn,sn,cs)*delta;
 q+=.12*vec2(sin(q.y*4.2+t*.19),cos(q.x*3.8-t*.16));
 float sweep=q.x*5.4+q.y*2.6+1.1*sin(q.y*3.2-t*.20);
 float fold=sweep+.24*sin(sweep*1.8+q.y*3.1+t*.12);
 float ridge=.5+.5*cos(fold);
 float crease=pow(.5+.5*sin(fold+.6),10.);
 float filament=.5+.5*sin(fold*2.0+q.y*2.4-t*.14);
 vec3 color=palette(q.x*.30+q.y*.22+ridge*.19+t*.018);
 // Shading follows the folds independently of the traveling palette.
 // Broad lit faces, a narrow rolled edge and a soft trough give each band depth.
 float face=.72+.28*ridge;
 color*=face*(1.-.20*crease);
 float sheen=pow(ridge,7.)*(.065+.035*filament);
 color+=sheen*(.35+.65*color);
 color*=1.-.08*smoothstep(.25,1.1,radius);
 gl_FragColor=vec4(color,1.);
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

export function createFlowRenderer(element) {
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
  const uniforms=Object.fromEntries(["time","aspect","count","a","b","c","d","e"].map(name=>[name,gl.getUniformLocation(program,"u_"+name)]));
 return {
  draw(time, count, colors) {
   gl.viewport(0,0,element.width,element.height);
   gl.uniform1f(uniforms.time,time);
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
