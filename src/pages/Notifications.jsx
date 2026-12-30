import {ContentRows} from "@/components/ContentSkeleton";
import {BrandMark} from '@/components/Logo';
import {serviceNotificationLink} from '@/lib/serviceNotificationLink';
import {useState,useRef} from "react";
import {useAuth} from "@/lib/AuthContext";
import LoadError from '@/components/LoadError';
import SafetyControls from '@/components/SafetyControls';
import {useSafety} from '@/context/SafetyContext';
import { Link, useSearchParams } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import {
  Bell,
  Heart,
  UserPlus,
  Music,
  MessageCircle,
  CheckCheck,
  Send,
  Search, X } from
"lucide-react";
import { useNotifications } from "@/hooks/useNotifications";
import Avatar from "@/components/Avatar";
import EmptyState from "@/components/EmptyState";
import { Image } from "@/components/ui/image";

const ICONS = {
  recap_ready: Music,
  new_follower: UserPlus,
  track_liked: Heart,
  new_upload_from_followed: Music,
  profile_comment: MessageCircle,
  music_request_new: Send,
  moment_shared: Send,
  track_shared: Send
};

function activityTime(value){const date=new Date(value);return Number.isNaN(date.getTime())?"":formatDistanceToNow(date,{addSuffix:true});}

function actorName(n) {
  if(n.type==='recap_ready'||n.type==='music_request_available'||n.type==='music_request_new')return 'PUBLIC';
  return n.actor?.display_name || n.actor?.full_name || n.actor_name || "PUBLIC member";
}
function getMessage(n) {
  if(n.subscription_id)return "released new music";
  return ({
    recap_ready:"Recap is ready. See your listening minutes, top album, and top song.",
    new_follower:"started following you",
    track_liked:"liked your track",
    new_upload_from_followed:"uploaded a new track",
    profile_comment:"commented on your profile",
    suggestion_shipped:"shipped an idea you supported",
    support_reply:"replied to your support request",
    music_request_available:"made requested music available",
    music_request_new:"has a new song request for uploaders",
    moment_shared:"sent you a Moment",
    track_shared:"sent you a song"
  })[n.type] || "sent you a notification";
}

export default function Notifications() {
  const {blocked}=useSafety(),{user}=useAuth();
  const [queryState,setQueryState]=useState({uid:null,value:""});
  const query=queryState.uid===user?.id?queryState.value:"";
  const setQuery=value=>setQueryState({uid:user?.id,value});
  const [params,setParams]=useSearchParams();
  const view=["all","unread","music","shared"].includes(params.get("view"))?params.get("view"):"all";
  const setView=value=>setParams(previous=>{const next=new URLSearchParams(previous);if(value==="all")next.delete("view");else next.set("view",value);return next;},{replace:true});
  const searchInput=useRef(null);
  const { notifications, loading, error, hasMore, reload, loadMore, unreadCount, countKnown, bulkPending, readPending, markAllAsRead, markAsRead } =
  useNotifications();

  const visibleNotifications=notifications.filter(n=>!blocked.has(n.actor_id)&&(view!=="unread"||!n.read)&&(view!=="music"||n.type==="track_shared"||n.type==="new_upload_from_followed"||n.type==="music_request_available"||n.type==="music_request_new"||n.type==="recap_ready")&&(view!=="shared"||n.type==="track_shared"||n.type==="moment_shared")&&(!query.trim()||[actorName(n),n.track?.title,n.track?.artist,n.comment,getMessage(n)].some(value=>String(value||"").toLowerCase().includes(query.trim().toLowerCase()))));

  const initialLoading=loading&&!notifications.length&&!error;
  return (
    <div className="notifications-page max-w-2xl mx-auto">
      <header className="page-intro"><h1>Activity</h1><p>Music, creators and people you follow.</p></header>
      <div className="notifications-workspace">
      <aside className="notifications-toolbar" aria-label="Activity controls">
      <div className="view-switch mb-5" role="group" aria-label="Notification filter">{[["all","All"],["unread","Unread"],["music","Music"],["shared","Shared"]].map(([value,label])=><button key={value} aria-pressed={view===value} onClick={()=>setView(value)} className={view===value?"active":""}>{label}{value==="unread"&&unreadCount>0&&countKnown&&<span className="ml-2 tabular-nums">{unreadCount}</span>}</button>)}</div>
      <div className="flex items-center justify-between gap-3 mb-5">
        {(unreadCount>0||bulkPending||(!countKnown&&!loading&&notifications.length>0))&&
        <button type="button" onClick={markAllAsRead} disabled={bulkPending||readPending} aria-busy={bulkPending}
          className="inline-flex items-center min-h-11 gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition disabled:opacity-60">
          <CheckCheck size={16} aria-hidden="true"/> {bulkPending?"Marking as read…":"Mark all read"}
        </button>}
      </div>
      </aside>
      <section className="notifications-results" aria-label="Activity results">
      <div className="notifications-search focus-within:border-foreground/40 flex items-center gap-3 rounded-2xl border border-border bg-card px-3"><Search size={18} aria-hidden="true"/><input ref={searchInput} className="min-w-0 flex-1 py-3 bg-transparent border-0 text-sm outline-none" type="search" aria-label="Search loaded activity" placeholder="Search loaded activity" value={query} onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{if(event.key==="Escape")setQuery("");}}/>{query&&<button type="button" className="w-11 h-11 grid place-items-center rounded-full shrink-0" aria-label="Clear activity search" onClick={()=>{setQuery("");searchInput.current?.focus();}}><X size={16}/></button>}</div>
      {error && <LoadError message="Some activity couldn’t load." onRetry={reload} />}
      <p className="notifications-count text-xs text-muted-foreground my-4" role="status">{initialLoading?"Loading activity…":error&&!notifications.length?"Activity unavailable":`${visibleNotifications.length} ${visibleNotifications.length===1?"item":"items"} shown${hasMore?" · More activity available below":""}`}</p>
      {initialLoading ? <ContentRows label="Loading activity" count={6}/> : error&&!notifications.length ? null : visibleNotifications.length === 0 ?
      <>
      <EmptyState
        icon={Bell}
        title={query.trim()?"No matching activity":hasMore?"No matches in this activity":view==="unread"?(countKnown&&unreadCount===0?"You’re all caught up":"No unread items in this page"):view==="shared"?"No shared songs or Moments yet":view==="music"?"No music activity here yet":"No notifications yet"}
        description={query.trim()?(hasMore?"Try another name, song or message, or load older activity.":"Try another name, song or message."):view==="unread"?(hasMore?"Load older activity to find more unread items.":"New notifications will appear here."):"When someone follows you, likes your track, sends you a song, or comments on your profile, you’ll see it here."} />
      {(query.trim()||view!=="all")&&<div className="flex justify-center"><button type="button" className="min-h-11 rounded-full bg-foreground/5 px-5 text-sm font-semibold hover:bg-foreground/10" onClick={()=>{setView("all");setQuery("");searchInput.current?.focus();}}>Show all activity</button></div>}
      </> :


      <div className="notifications-grid space-y-1.5" data-view={view} role="list">
          {visibleNotifications.map((n) => {
          const Icon = ICONS[n.type] || Bell;
          const serviceLink=serviceNotificationLink(n),serviceNotice=!!serviceLink;
          const profileLink = serviceNotice?null:n.subscription_id && n.actor_name ? `/artist?name=${encodeURIComponent(n.actor_name)}` : n.actor_id ? `/profile/${encodeURIComponent(n.actor_id)}` : null;
          const handle = () => {if (!n.read) markAsRead(n.id);};
          const content =
          <div
            className={`notification-content flex items-start gap-3 p-3 rounded-2xl transition ${
            n.read ? "bg-transparent" : "bg-foreground/[0.03]"}`
            }>
            
                <div className="notification-avatar relative shrink-0">
                  {profileLink ? <Link to={profileLink} onClick={handle} aria-label={`View ${actorName(n)} profile`} className="block rounded-full focus-visible:ring-2 focus-visible:ring-ring"><Avatar user={n.actor || {display_name:actorName(n),avatar_url:n.actor_avatar_url||""}} size={44}/></Link> : <Avatar user={n.actor || {display_name:actorName(n),avatar_url:n.actor_avatar_url||""}} size={44}/>}
                  <div className="pointer-events-none absolute bottom-0 right-0 w-5 h-5 rounded-full bg-background grid place-items-center ring-1 ring-border">
                    <Icon size={11} className="text-foreground/60" />
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="notification-message text-sm text-foreground/80 leading-snug">
                    {n.type === "recap_ready" ? <><strong>Your <BrandMark/> Recap is ready</strong><span className="block">See your listening minutes, top album, and top song.</span></> : <>{profileLink ? <Link to={profileLink} onClick={handle} className="font-semibold text-foreground hover:underline focus-visible:underline">{actorName(n)}</Link> : <span className="font-semibold">{["music_request_available","music_request_new"].includes(n.type) ? <BrandMark/> : actorName(n)}</span>}{" "}{getMessage(n)}</>}
                  </p>
                  {n.track &&
                  <Link to={`/track/${encodeURIComponent(n.track.id || n.track_id)}`} onClick={handle} aria-label={`Open ${n.track.title}`} className="notification-track mt-2 flex items-center gap-2.5 p-2 rounded-xl bg-foreground/[0.04]">
                      <div className="w-9 h-9 rounded-lg overflow-hidden bg-foreground/10 shrink-0 grid place-items-center">
                        {n.track.cover_art_url ?
                      <Image
                        src={n.track.cover_art_url}
                        fittingType="fill"
                        alt=""
                        className="w-full h-full" /> :

                      <Music size={14} className="text-foreground/40" />
                      }
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold truncate">{n.track.title}</div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {n.track.artist || n.track.uploader_name || "Unknown"}
                        </div>
                      </div>
                    </Link>
                  }
                  {serviceNotice&&<Link className="block mt-2 text-sm underline" onClick={handle} to={serviceLink.to}>{serviceLink.label}</Link>}
                  {n.comment &&
                  <p className="mt-1.5 text-xs italic text-foreground/70 break-words">
                      "{n.comment}"
                    </p>
                  }
                  <span className="text-[11px] text-foreground/40">
                    {activityTime(n.created_date)}
                  </span>
                </div>
                {!n.read &&
            <button type="button" aria-label="Mark notification as read" disabled={bulkPending} title="Mark as read" onClick={handle} className="w-11 min-h-11 disabled:opacity-50 shrink-0 -mr-2 -mt-2 rounded-full grid place-items-center group hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring"><span className="w-2 h-2 rounded-full bg-foreground group-hover:bg-foreground/60" aria-hidden="true"/></button>
            }
              </div>;

          return <div className="notification-item" role="listitem" key={n.id}>{content}<SafetyControls type="notification" id={n.id} userId={n.actor_id} label="note"/></div>;

        })}
        </div>
      }
      {hasMore&&<button className="notification-load-more min-h-11 border rounded-full px-4 py-2 mt-4" disabled={loading} onClick={loadMore}>{loading?"Loading…":"Load older notifications"}</button>}
      </section>
      </div>
    </div>);

}