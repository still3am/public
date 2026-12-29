// Preserve the CSS animation's phase; let interaction wake it for a bounded
// interval. A single timer covers all surfaces and is not recreated per move.
export function createHaloActivity({now=()=>Date.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),allowed=()=>true,duration=7600}={}){
 const active=new Map();let timer=null;
 function clearSurface(surface){
  if(active.delete(surface))surface.removeAttribute("data-pm-halo-active");
 }
 function clear(){
  for(const surface of active.keys())clearSurface(surface);
  if(timer!==null){cancel(timer);timer=null;}
 }
 function arm(){
  if(timer!==null||!active.size)return;
  const deadline=Math.min(...active.values());
  timer=schedule(sweep,Math.max(1,deadline-now()));
 }
 function sweep(){
  timer=null;
  if(!allowed()){clear();return;}
  const time=now();
  for(const [surface,deadline] of active)if(!surface.isConnected||deadline<=time)clearSurface(surface);
  arm();
 }
 function pulse(surface,ms=duration){
  if(!surface?.isConnected||!allowed())return false;
  if(!active.has(surface))surface.setAttribute("data-pm-halo-active","");
  active.set(surface,Math.max(active.get(surface)||0,now()+ms));
  arm();return true;
 }
 function prune(valid){
  for(const surface of active.keys())if(!valid(surface))clearSurface(surface);
  if(!active.size&&timer!==null){cancel(timer);timer=null;}
 }
 return {pulse,clear,prune};
}
