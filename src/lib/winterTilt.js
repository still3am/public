// Device movement is used only for the current, local winter animation.
// No sensor values are stored or sent anywhere.
const RAD=Math.PI/180;
const bound=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
export const neutralSnowTilt=()=>({x:0,y:1,lean:0});
export function snowTiltVector(beta,gamma,screenAngle=0){
 if(!Number.isFinite(beta)||!Number.isFinite(gamma)||Math.abs(beta)>180||Math.abs(gamma)>90)return null;
 const b=beta*RAD,g=gamma*RAD,angle=(Number.isFinite(screenAngle)?screenAngle:0)*RAD;
 // Gravity projected onto the device's natural screen plane, then rotated
 // into the current viewport. A flat phone keeps the normal gentle snowfall.
 const naturalX=Math.cos(b)*Math.sin(g),naturalY=Math.sin(b);
 const rawX=naturalX*Math.cos(angle)+naturalY*Math.sin(angle);
 const rawY=-naturalX*Math.sin(angle)+naturalY*Math.cos(angle);
 const x=Math.abs(rawX)<.025?0:bound(rawX,-1,1);
 const y=.75+.25*bound(rawY,0,1);
 return {x,y,lean:-Math.atan2(x,Math.max(.5,y))*.75};
}
export function smoothSnowTilt(current,target,seconds){
 const dt=bound(Number.isFinite(seconds)?seconds:0,0,.1);
 const amount=1-Math.exp(-dt*7.5);
 for(const k of ["x","y","lean"])current[k]+=(target[k]-current[k])*amount;
 return current;
}
export function snowOrientationPermission(win){
 if(!win||win.isSecureContext===false||!win.DeviceOrientationEvent)return "unsupported";
 return typeof win.DeviceOrientationEvent.requestPermission==="function"?"prompt":"available";
}
export async function requestSnowOrientation(win){
 const mode=snowOrientationPermission(win);
 if(mode!=="prompt")return mode;
 try{return await win.DeviceOrientationEvent.requestPermission()==="granted"?"granted":"denied";}
 catch{return "denied";}
}
export function snowScreenAngle(win){
 const angle=win?.screen?.orientation?.angle;
 return Number.isFinite(angle)?angle:Number.isFinite(win?.orientation)?win.orientation:0;
}
