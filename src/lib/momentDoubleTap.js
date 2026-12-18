// Tracks taps only: native scrolling, photo navigation, and long presses stay independent.
export function createMomentDoubleTap(){
 let down=null,first=null;
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 function cancel(){down=null;first=null;}
 return {
  cancel,
  start(point){if(!point?.key){cancel();return;}down=point;},
  move(point){if(down&&point?.id===down.id&&distance(down,point)>13)cancel();},
  end(point){
   const start=down;down=null;
   if(!start||!point||start.id!==point.id||start.key!==point.key||distance(start,point)>13||point.at-start.at>240){cancel();return null;}
   if(first?.key===point.key&&first.type===point.type&&point.at-first.at>=0&&point.at-first.at<=330&&distance(first,point)<=36){
    first=null;return point.key;
   }
   first=point;return null;
  }
 };
}
