import {recapNoticeFilter} from '@/lib/recapRelease';
import {readTrackMetadata,notificationReadDatabase} from '@/api/base44Client';
import {markNotificationRead,markAllNotificationsRead} from '@/lib/notificationRead';
import {useArtistReleases} from "@/hooks/useArtistReleases";
import { useCallback, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { getUsersByIds } from "@/lib/userLookup";
import { coalesce } from "@/lib/coalesce";
import { reportActionError } from "@/lib/actionError";

// Lightweight unread-count badge for nav surfaces.
export function useUnreadCount() {
  const releases=useArtistReleases();
  const { user } = useAuth();
  const [badge, setBadge] = useState({uid:null,count:0});

  useEffect(() => {
    if (!user) {setBadge({uid:null,count:0});return;}
    let cancelled = false,busy=false,again=false;
    async function load() {
      if(cancelled||document.hidden)return;if(busy){again=true;return;}busy=true;
      try {
        // Only the badge number is needed here — a small page is enough and
        // keeps this read cheap since it runs on every app load.
        // A count, not a page: the badge has to be right even when there are
        // more unread notifications than one page holds.
        // Straight from the database: the bell keeps working when functions don't.
        const unread = await notificationReadDatabase.entities.Notification.count({
          ...recapNoticeFilter(),
          user_id: user.id,
          read: false,
        });
        if (!cancelled&&Number.isSafeInteger(unread)&&unread>=0) setBadge({uid:user.id,count:unread});
      } catch {
        /* preserve the last confirmed unread count */
      }finally{busy=false;if(again){again=false;if(!cancelled&&!document.hidden)reload();}}
    }
    // A burst of likes/follows arrives as several events — collapse them.
    const reload = coalesce(load, 1500);
    let unsub=()=>{};try{unsub=base44.entities.Notification.subscribe(event=>{const recipient=event?.data?.user_id;if(!recipient||recipient===user.id)reload();});}catch{}
    load();const visible=()=>{if(!document.hidden)reload();};
    const timer=setInterval(visible,60000);window.addEventListener("notifications:changed",visible);window.addEventListener("focus",visible);document.addEventListener("visibilitychange",visible);
    return () => {
      cancelled = true;clearInterval(timer);window.removeEventListener("notifications:changed",visible);window.removeEventListener("focus",visible);document.removeEventListener("visibilitychange",visible);
      reload.cancel();
      unsub();
    };
  }, [user?.id]);

  return (badge.uid===user?.id?badge.count:0)+releases.unread;
}

// Notifications load in pages; mark-all is scoped to the current user on the server.
export function useNotifications(){
 const releases=useArtistReleases();
 const {user}=useAuth();
 const [owner,setOwner]=useState(null),[notifications,setNotifications]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(false),[hasMore,setHasMore]=useState(false),[unreadCount,setUnreadCount]=useState(0);
 const [countKnown,setCountKnown]=useState(false),[bulkPending,setBulkPending]=useState(false);
 const paging=useRef({pages:0,hasMore:false});
 const cursor=useRef(null),epoch=useRef(0),busy=useRef(false),refreshPending=useRef(false),mounted=useRef(true),account=useRef(user?.id),readingIds=useRef(new Set()),markingAll=useRef(false),mutationVersion=useRef(0);account.current=user?.id;
 const load=useCallback(async(reset=true)=>{
  if(!user?.id){setOwner(null);setNotifications([]);setUnreadCount(0);setLoading(false);return;}
  if(busy.current){if(reset)refreshPending.current=true;return;}
  const request=++epoch.current,uid=user.id,mutation=mutationVersion.current;busy.current=true;setLoading(true);setError(false);
  try{
   const page=await base44.entities.Notification.filter({user_id:uid,...recapNoticeFilter()},{sort:'-created_date',limit:50,...(!reset&&cursor.current?{cursor:cursor.current}:{})});
   const items=Array.isArray(page)?page:page?.items;
   if(!Array.isArray(items))throw Error("Invalid notification response");
   if(page.has_more&&(typeof page.next_cursor!=="string"||!page.next_cursor||(!reset&&page.next_cursor===cursor.current)))throw Error("Notifications could not finish loading. Please retry.");
   if(request!==epoch.current||account.current!==uid)return;
   const actorsRead=getUsersByIds([...new Set(items.map(n=>n.actor_id||n.sender_id).filter(Boolean))]).catch(()=>[]);
   const ids=[...new Set(items.map(n=>n.track_id).filter(Boolean))];
   const tracksRead=ids.length?readTrackMetadata({id:{$in:ids}},{sort:"-created_date",limit:50,fields:["id","title","artist","uploader_name","cover_art_url","uploader_id","is_published","approval_status"]}).then(result=>Array.isArray(result)?result:result?.items||[]).catch(()=>[]):Promise.resolve([]);
   const countRead=notificationReadDatabase.entities.Notification.count({user_id:uid,read:false,...recapNoticeFilter()}).catch(()=>null);
   const [actors,tracks,count]=await Promise.all([actorsRead,tracksRead,countRead]);
   if(request!==epoch.current||account.current!==uid)return;
   // A read mutation can finish before an older page/count response arrives.
   // Discard that stale response instead of resurrecting unread badges.
   if(mutation!==mutationVersion.current){refreshPending.current=true;return;}
   const actorMap=new Map(actors.map(a=>[a.id,a])),trackMap=new Map(tracks.map(t=>[t.id,t]));
   setOwner(uid);
   setNotifications(prev=>{
    const previous=new Map(prev.map(n=>[n.id,n]));
    const enriched=items.map(n=>({...n,actor_id:n.actor_id||n.sender_id,actor:actorMap.get(n.actor_id||n.sender_id)||previous.get(n.id)?.actor||(n.actor_name?{id:n.actor_id||n.sender_id,display_name:n.actor_name,avatar_url:n.actor_avatar_url||''}:null),track:trackMap.get(n.track_id)||null}));
    const merged=enriched.map(n=>readingIds.current.has(n.id)?{...n,read:true}:n);
    if(!reset)return [...prev,...merged.filter(n=>!previous.has(n.id))];
    const boundary=items.at(-1)?.created_date,headIds=new Set(items.map(n=>n.id));
    const older=page.has_more&&boundary?prev.filter(n=>!headIds.has(n.id)&&n.created_date<=boundary):[];
    return [...merged,...older];
   });
   const more=!!page.has_more&&!!page.next_cursor;
   if(!reset||paging.current.pages<=1||!more){
    cursor.current=page.next_cursor||null;paging.current={pages:reset?1:paging.current.pages+1,hasMore:more};setHasMore(more);
   }else setHasMore(paging.current.hasMore);if(!markingAll.current&&!readingIds.current.size){const valid=Number.isSafeInteger(count)&&count>=0;setCountKnown(valid);if(valid)setUnreadCount(count);}
  }catch{if(request===epoch.current&&account.current===uid){setOwner(uid);setError(true);}}
  finally{if(request===epoch.current){setLoading(false);busy.current=false;if(refreshPending.current){refreshPending.current=false;if(mounted.current&&!document.hidden)queueMicrotask(()=>{if(mounted.current&&account.current===uid)load(true);});}}}
 },[user?.id]);
 useEffect(()=>{
  mounted.current=true;refreshPending.current=false;cursor.current=null;paging.current={pages:0,hasMore:false};epoch.current++;busy.current=false;readingIds.current.clear();markingAll.current=false;mutationVersion.current++;setOwner(null);setHasMore(false);setNotifications([]);setUnreadCount(0);setCountKnown(false);setBulkPending(false);load(true);
  if(!user?.id)return;
  const reload=coalesce(()=>{if(!document.hidden)load(true);},1500);let unsub=()=>{};try{unsub=base44.entities.Notification.subscribe(event=>{const recipient=event?.data?.user_id;if(!recipient||recipient===user.id)reload();});}catch{}
  const visible=()=>{if(!document.hidden)reload();};const timer=setInterval(visible,60000);
  window.addEventListener("notifications:changed",visible);window.addEventListener("focus",visible);document.addEventListener("visibilitychange",visible);
  return()=>{mounted.current=false;epoch.current++;clearInterval(timer);window.removeEventListener("notifications:changed",visible);window.removeEventListener("focus",visible);document.removeEventListener("visibilitychange",visible);reload.cancel();unsub();};
 },[load,user?.id]);
 async function markAllAsRead(){
  const uid=user?.id;if(!uid||account.current!==uid||owner!==uid||markingAll.current||readingIds.current.size)return;
  // Capture intent when clicked, not after the artist-release request finishes.
  // Do not hide unread rows before the native write has been confirmed.
  const cutoff=new Date();mutationVersion.current++;markingAll.current=true;setBulkPending(true);
  try{
   try{await releases.markRead();}catch(error){if(account.current===uid)reportActionError(error,"Release notifications couldn’t be marked read.");}
   if(account.current!==uid)return;
   // A failed or stale count is not evidence that no records need updating.
   await markAllNotificationsRead(notificationReadDatabase,uid,cutoff);
   if(account.current!==uid)return;
   setNotifications(prev=>prev.map(n=>new Date(n.created_date).getTime()<=cutoff.getTime()?{...n,read:true}:n));setUnreadCount(0);setCountKnown(false);
  }
  catch(error){if(account.current===uid){
   // The server may have confirmed only some batches. Discard older pages so
   // their cached read flags cannot misrepresent the partially completed write.
   cursor.current=null;paging.current={pages:0,hasMore:false};setHasMore(false);setNotifications(prev=>prev.slice(0,50));setCountKnown(false);
   reportActionError(error,"Some notifications could not be marked read. Activity will refresh.");
  }}
  finally{if(account.current===uid){mutationVersion.current++;markingAll.current=false;setBulkPending(false);window.dispatchEvent(new Event("notifications:changed"));await load(true);}}
 }
 async function markAsRead(id){
  if(markingAll.current)return;
  if(id.startsWith("release:")){try{await releases.markRead(id);}catch(error){reportActionError(error,"Couldn’t mark this release as read.");}return;}
  const uid=user?.id,wasUnread=notifications.some(n=>n.id===id&&!n.read);
  if(!uid||owner!==uid||account.current!==uid||!wasUnread||markingAll.current||readingIds.current.has(id))return;
  mutationVersion.current++;readingIds.current.add(id);
  setNotifications(prev=>prev.map(n=>n.id===id?{...n,read:true}:n));setUnreadCount(n=>Math.max(0,n-1));
  try{await markNotificationRead(notificationReadDatabase,uid,id);}
  catch(error){if(account.current===uid){setNotifications(prev=>prev.map(n=>n.id===id?{...n,read:false}:n));setUnreadCount(n=>n+1);reportActionError(error,"This notification could not be marked as read. Please retry.");}}
  finally{if(account.current===uid){mutationVersion.current++;readingIds.current.delete(id);window.dispatchEvent(new Event("notifications:changed"));}}
 }
 const releasedIds=new Set(releases.items.map(n=>n.track_id));
 const own=!!user?.id&&owner===user.id;
 const merged=[...(own?notifications:[]).filter(n=>n.type!=="new_upload_from_followed"||!releasedIds.has(n.track_id)),...releases.items].sort((a,b)=>new Date(b.created_date).getTime()-new Date(a.created_date).getTime());
 return {notifications:merged,loading:!!user?.id&&!own||loading,error:own&&error||releases.error,hasMore:own&&hasMore,unreadCount:(own?Math.max(unreadCount,notifications.filter(n=>!n.read).length):0)+releases.unread,countKnown:own&&countKnown&&!releases.error,bulkPending:own&&bulkPending,readPending:own&&readingIds.current.size>0,markAllAsRead,markAsRead,reload:()=>{releases.refresh();return load(true);},loadMore:()=>load(false)};
}