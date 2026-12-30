// A single recipient-scoped count read/watch serves every mounted navigation surface.
export function createUnreadBadgeStore({readCount,watch,visible=()=>true,delay=1500,deadline=12000,timers=globalThis}){
 const entries=new Map();
 const later=(fn,ms)=>timers.setTimeout(fn,ms),cancel=id=>timers.clearTimeout(id);
 return {
  subscribe(uid,onCount){
   if(!uid)return ()=>{};
   let entry=entries.get(uid);
   if(!entry){
    const listeners=new Set();
    let disposed=false,busy=false,again=false,pending=null,timeout=null,rejectExpiry=null,stop=()=>{},count=0;
    const schedule=()=>{
     if(disposed||!visible())return;
     if(pending!==null)cancel(pending);
     pending=later(()=>{pending=null;load();},delay);
    };
    async function load(){
     if(disposed||!visible())return;
     if(busy){again=true;return;}
     busy=true;
     try{
      const expiry=new Promise((_,reject)=>{rejectExpiry=reject;timeout=later(()=>reject(Error("Unread count timed out")),deadline);});
      const next=await Promise.race([Promise.resolve().then(()=>readCount(uid)),expiry]);
      if(!disposed&&Number.isSafeInteger(next)&&next>=0&&next!==count){
       count=next;
       for(const listener of listeners)listener(count);
      }
     }catch{/* keep the previously confirmed badge */}
     finally{
      if(timeout!==null)cancel(timeout);
      timeout=null;rejectExpiry=null;busy=false;
      if(again){again=false;schedule();}
     }
    }
    entry={listeners,current:()=>count,dispose(){
     disposed=true;again=false;
     if(pending!==null)cancel(pending);
     if(timeout!==null)cancel(timeout);
     rejectExpiry?.(Error('Badge disposed'));
     stop();listeners.clear();
    }};
    entries.set(uid,entry);
    listeners.add(onCount);
    try{stop=watch(uid,schedule)||(()=>{});}catch{}
    load();
   }else entry.listeners.add(onCount);
   onCount(entry.current());
   let active=true;
   return ()=>{
    if(!active)return;active=false;
    entry.listeners.delete(onCount);
    if(!entry.listeners.size&&entries.get(uid)===entry){entries.delete(uid);entry.dispose();}
   };
  }
 };
}

// The side is the inward-facing popover direction, not the dock edge.
// Clamp the cross-axis so a menu at the end of a rail can still show an alert.
export function notificationBubblePosition(rect,rail,side,width,height){
 if(!rect?.width||!rect?.height||width<100||height<60||rect.right<=0||rect.left>=width||rect.bottom<=0||rect.top>=height)return null;
 const box=rail||rect;
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 let x=rect.left+rect.width/2,y=rect.top+rect.height/2;
 if(side==="top"||side==="bottom"){
  x=clamp(x,46,width-46);
  y=side==="top"?box.top-28:box.bottom+28;
  if(y<22||y>height-22)return null;
 }else if(side==="left"||side==="right"){
  y=clamp(y,22,height-22);
  x=side==="left"?box.left-44:box.right+44;
  if(x<46||x>width-46)return null;
 }else return null;
 return {x,y,side};
}
