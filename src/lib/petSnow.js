// Snow uses its existing foreground canvas. No second timer or physics loop.
const finite=(...values)=>values.every(Number.isFinite);
export function petPawContact(rect,edge){
 if(!rect||!finite(rect.left,rect.top,rect.right,rect.bottom)||rect.right<=rect.left||rect.bottom<=rect.top)return null;
 const x=(rect.left+rect.right)/2,y=(rect.top+rect.bottom)/2;
 if(edge==="bottom")return {x,y:rect.bottom-2};
 if(edge==="top")return {x,y:rect.top+2};
 if(edge==="left")return {x:rect.left+2,y};
 if(edge==="right")return {x:rect.right-2,y};
 return null;
}
export function planPetSnow(prev,point,reacting,now,nearFlake=false){
 if(!point||!finite(point.x,point.y,now))return {next:null,action:null};
 const baseline={...point,reacting:!!reacting,at:now,last:prev?.last??-Infinity};
 if(!prev||!finite(prev.x,prev.y,prev.at)||now-prev.at>900)return {next:baseline,action:null};
 const dx=point.x-prev.x,dy=point.y-prev.y,dist=Math.hypot(dx,dy);
 // A dock relocation/resize is not a paw sweep.
 if(dist>64)return {next:{...baseline,last:now},action:null};
 let action=null;
 if(reacting&&!prev.reacting)action="pounce";
 else if(!reacting&&nearFlake&&now-baseline.last>=870)action="swat";
 else if(!reacting&&dist>=1.8&&now-baseline.last>=250)action="walk";
 if(action){
  baseline.last=now;
  const direction=dist>1?Math.sign(dx||dy):1;
  return {next:baseline,action,dx,dy,direction};
 }
 return {next:baseline,action:null};
}
// Tiny footprints that diffuse through the existing heightfield, with a
// small lip of snow ahead. Do not interrupt the initial snow-rise animation.
export function pawSnowBank(bank,position,direction=1,strength=.12,now=0){
 if(!bank||bank.kind==="icicles"||bank.riseStart!==null||!finite(position,direction,strength,now)||position<0||position>bank.width||bank.width<=0)return 0;
 const h=bank.heights,n=h.length,step=bank.width/(n-1),radius=Math.min(12,bank.width*.19);
 let moved=0;
 for(let i=1;i<n-1;i++){
  const d=Math.abs(i*step-position);if(d>=radius)continue;
  const falloff=(1-d/radius)**2;
  const amount=Math.max(0,Math.min(h[i]-bank.base[i]*.25,bank.height*Math.max(0,Math.min(.2,strength))*falloff));
  h[i]-=amount;moved+=amount;
 }
 if(moved<=0)return 0;
 const index=Math.max(1,Math.min(n-2,Math.round((position+Math.sign(direction||1)*radius*.75)/step)));
 h[index]=Math.min(bank.height*.86,h[index]+moved*.28);
 bank.touched=now;return moved;
}
