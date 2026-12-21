import { MoreHorizontal } from "lucide-react";

export default function MenuDots({size, unread}) {
 return <span aria-hidden="true" className="relative inline-flex">
   <MoreHorizontal size={size} strokeWidth={1.9}/>
   {unread && <span style={{position:"absolute",right:-2,top:-1,width:7,height:7,borderRadius:"50%",background:"currentColor",pointerEvents:"none"}}/>}
 </span>;
}