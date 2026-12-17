// Pointer movement and native scroll cancel the press instead of sending a reaction.
export function startReactionPress({pointerId,clientX,clientY},fire,timers=globalThis){
 let pending=true;
 const timer=timers.setTimeout(()=>{if(pending){pending=false;fire();}},450);
 function cancel(){pending=false;timers.clearTimeout(timer);}
 return {cancel,move:event=>{if(event.pointerId===pointerId&&Math.hypot(event.clientX-clientX,event.clientY-clientY)>10)cancel();}};
}
