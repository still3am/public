const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
export function arcFrame(center,middle,step){
 const signed=clamp((center-middle)/Math.max(1,step),-4,4),distance=Math.abs(signed);
 return {drop:Number((distance*distance*3.5).toFixed(2)),scale:Number(Math.max(.71,1-.15*Math.min(1,distance)-.045*Math.max(0,distance-1)).toFixed(3)),tilt:Number(clamp(signed*5,-13,13).toFixed(2))};
}
export function arcSnapIndex(centers,middle,velocity=0,step=1){
 const target=middle+clamp(Number.isFinite(velocity)?velocity*145:0,-step*1.75,step*1.75);
 let best=0;
 for(let i=1;i<centers.length;i++)if(Math.abs(centers[i]-target)<Math.abs(centers[best]-target))best=i;
 return best;
}
export function arcScrollTarget(center,width,max){return clamp((Number.isFinite(center)?center:0)-width/2,0,Math.max(0,max))}
