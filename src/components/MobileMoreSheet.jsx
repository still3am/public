import {Music2, FolderOpen, CloudOff, LifeBuoy} from 'lucide-react';
import { useEffect, useRef } from "react";
import { NavLink } from "react-router-dom";
import {
  X,
  ChevronRight, SlidersHorizontal,
  Upload,
  BarChart3,
  Clock,
  Disc3,
  Lightbulb,
  Shield,
  Bell, MessageCircle } from
"lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { canUploadMusic } from "@/lib/creatorAccess";
import { useUnreadCount } from "@/hooks/useNotifications";
import {useMessagesUnread} from "@/hooks/useMessagesUnread";

const ITEMS = [
  { to: "/top", icon: BarChart3, label: "Top Charts" },
  { to: "/recent", icon: Clock, label: "Recently Added" },
  { to: "/records", icon: Disc3, label: "Artists" },
  { to: "/music-requests", icon: Music2, label: "Music Requests" },
  { to: "/suggestions", icon: Lightbulb, label: "Ideas" },
];


/** @param {any} props */
export function mobileDestinations(user){
  return [
    ...ITEMS,
    ...(user ? [{to:"/messages",icon:MessageCircle,label:"Messages"}, {to:"/downloads",icon:CloudOff,label:"Offline music"}, { to: "/notifications", icon: Bell, label: "Notifications" }] : []),
    ...(canUploadMusic(user) ? [{ to: "/upload", icon: Upload, label: "Upload music" },{to:"/my-uploads",icon:FolderOpen,label:"Your uploads"}] : []),
    {to:"/support",icon:LifeBuoy,label:"Help & support"},
    ...(user?.role === "admin" ? [{ to: "/admin", icon: Shield, label: "Admin" }] : []),
  ];
}
export default function MobileMoreSheet({ onClose, destinations, onCustomize }) {
  const heading = useRef(null);
  const { user } = useAuth();
  const unread = useUnreadCount(),dmUnread=useMessagesUnread();
  const items = destinations ?? mobileDestinations(user);
  const groups = [
    ["Communication",items.filter(item=>["/messages","/notifications"].includes(item.to))],
    ["Your music",items.filter(item=>["/library","/downloads","/upload","/my-uploads"].includes(item.to)||item.to.startsWith("/playlist/"))],
    ["Discover", items.filter(item=>["/","/moments","/top","/recent","/records"].includes(item.to))]
  ];
  const grouped=new Set(groups.flatMap(([,links])=>links));
  groups.push(["Community & help",items.filter(item=>!grouped.has(item))]);
  useEffect(() => {
    const root = document.documentElement;
    const hadModalClass = root.classList.contains("modal-open");
    const previousOverflow = document.body.style.overflow;
    root.classList.add("modal-open");
    document.body.style.overflow = "hidden";
    heading.current?.focus({ preventScroll: true });
    return () => {
      if (!hadModalClass) root.classList.remove("modal-open");
      document.body.style.overflow = previousOverflow;
    };
  }, []);
  return (
    <div role="dialog" aria-modal="true" aria-label="More pages" data-public-dialog tabIndex={-1} onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();onClose?.();}}} className="fixed inset-0 z-[60] flex items-end justify-center md:hidden">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        className="motion-safe:animate-in motion-safe:slide-in-from-bottom-4 motion-safe:fade-in motion-safe:duration-200 relative w-full max-h-[min(88dvh,800px)] flex flex-col bg-card rounded-t-3xl border border-border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] overflow-hidden"
        onClick={(e) => e.stopPropagation()}>
        
        <div aria-hidden="true" className="w-10 h-1 bg-foreground/20 rounded-full mx-auto mb-4 shrink-0" />
        <div className="flex items-center justify-between mb-2 shrink-0">
          <h2 ref={heading} tabIndex={-1} className="text-2xl font-bold tracking-tight outline-none">More</h2>
          <button
            onClick={onClose}
            type="button"
            className="w-11 h-11 grid place-items-center rounded-full bg-foreground/5 hover:bg-foreground/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
            aria-label="Close More menu">
            
            <X size={18} />
          </button>
        </div>
        <div className="flex flex-col gap-4 min-h-0 overflow-y-auto overscroll-contain pb-1">
          {onCustomize && <button type="button" onClick={onCustomize} className="flex w-full items-center gap-3 px-3 py-2 rounded-2xl bg-foreground/5 text-sm font-semibold shrink-0"><span className="w-10 h-10 rounded-xl grid place-items-center bg-foreground/5"><SlidersHorizontal size={18}/></span>Customize navigation</button>}
          {groups.map(([name,links])=>links.length>0&&(
          <section key={name} className="shrink-0 min-w-0" aria-label={name}>
          <h3 className="pl-3 mb-1 text-xs font-semibold text-muted-foreground">{name}</h3>
          <div className="rounded-2xl bg-foreground/[0.035] divide-y divide-foreground/[0.06]">
          {links.map(({ to, icon: Icon, label }) =>
          <NavLink
            key={to}
            to={to}
            end
            onClick={onClose}
            className={({ isActive }) => `relative w-full min-h-[52px] flex items-center justify-start gap-3 px-3 py-2 rounded-xl transition-colors active:bg-foreground/10 text-left shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2 ${
              isActive ? "bg-foreground/5 text-foreground" : "hover:bg-foreground/[0.05] text-foreground"
            }`}>
            
              <span className="w-8 h-8 rounded-xl grid place-items-center shrink-0"><Icon size={18} className="text-foreground/70" /></span>
              <span className="text-[15px] font-medium flex-1 min-w-0 break-words">{label}</span>
              {(to === "/notifications" && unread > 0 || to === "/messages" && dmUnread>0) &&
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-foreground text-background text-[10px] font-bold grid place-items-center shrink-0">
                  {(to==="/messages"?dmUnread:unread)>99?"99+":(to==="/messages"?dmUnread:unread)}
                </span>
            }
              <ChevronRight size={16} aria-hidden="true" className="text-foreground/30 shrink-0" />
            </NavLink>
          )}
          </div>
          </section>
          ))}
        </div>
        

        
      </div>
    </div>);

}