// Keep a previously authorized list during a transient read failure only.
// An explicit authentication/authorization denial invalidates that source.
export function freshPickerPart(previous,result){
 if(result.status==='fulfilled')return Array.isArray(result.value)?result.value:[];
 const err=result.reason,status=Number(err?.response?.status??err?.status);
 return status===401||status===403?[]:previous;
}

// One foreground retry per failed load, with cancellation on close/account change.
// A timer that expires while hidden must not consume the available retry.
export function schedulePickerRetry({canRun,run,doc=document,delay=30000,setTimer=setTimeout,clearTimer=clearTimeout}){
 let done=false,timer;
 const schedule=()=>{
  if(timer!==undefined){clearTimer(timer);timer=undefined;}
  if(done||doc.hidden||!canRun())return;
  timer=setTimer(()=>{
   timer=undefined;
   if(done||doc.hidden||!canRun())return;
   done=true;doc.removeEventListener('visibilitychange',schedule);run();
  },delay);
 };
 doc.addEventListener('visibilitychange',schedule);
 schedule();
 return ()=>{done=true;if(timer!==undefined)clearTimer(timer);doc.removeEventListener('visibilitychange',schedule);};
}
