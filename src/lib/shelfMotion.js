export function clampShelfOffset(value,end){return Math.max(0,Math.min(Math.max(0,end),Number.isFinite(value)?value:0));}
// Clamp each card's snap position to the rail, then collapse duplicate reachable
// positions (multiple final cards in a wide viewport share one end position).
export function shelfStops(children,end){
 const max=Math.max(0,end),epsilon=1;
 const sorted=[0,max,...children.filter(Number.isFinite).map(x=>clampShelfOffset(x,max))].sort((a,b)=>a-b);
 const stops=[];for(const offset of sorted){if(!stops.length||offset-stops.at(-1)>epsilon)stops.push(offset);else if(offset===max)stops[stops.length-1]=max;}
 return stops;
}
export function nearestShelfStop(stops,left){let index=0;for(let i=1;i<stops.length;i++)if(Math.abs(stops[i]-left)<Math.abs(stops[index]-left))index=i;return index;}
// Keep one familiar edge of the last page in view. Wide single children
// (a nested grid, for example) still need intermediate scroll positions.
export function nextShelfOffset(stops,current,width,direction,end){
 const left=clampShelfOffset(current,end),reach=width*.94;
 let index=-1,distance=0;
 for(let i=0;i<stops.length;i++){
  const delta=(stops[i]-left)*direction;
  if(delta>2&&delta<=reach&&delta>distance){index=i;distance=delta;}
 }
 return clampShelfOffset(index===-1?left+direction*width*.85:stops[index],end);
}
