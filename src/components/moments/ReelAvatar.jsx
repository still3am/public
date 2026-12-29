import {useQuery} from '@tanstack/react-query';
import {readTrackMetadata} from '@/api/base44Client';
import {useAuth} from '@/lib/AuthContext';
import Avatar from '@/components/Avatar';
import ProfileBadge from '@/components/profile/AdminProfileBadge';
import usePlaybackAppearance from '@/hooks/usePlaybackAppearance';
import {useCoverPalette} from '@/hooks/useCoverPalette';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import {reelBadgeAppearance} from '@/lib/reelBadgeAppearance';

function AdminBadge({person,active}){
 const flow=usePlaybackAppearance(),{user}=useAuth();
 const trackId=(person.profile_background_mode||'auto')==='auto'?person.featured_track_id:'';
 const {data:artwork=''}=useQuery({
  queryKey:['reel-badge-cover',user?.id,trackId],enabled:!!trackId&&active,staleTime:300000,retry:false,
  queryFn:async()=>{
   const page=await readTrackMetadata({id:trackId,is_published:true,approval_status:'approved'},{limit:1,fields:['id','cover_art_url']});
   return (Array.isArray(page)?page:page?.items||[])[0]?.cover_art_url||'';
  },
 });
 const cover=useCoverUrl(artwork);
 const {colors}=useCoverPalette(cover);
 const appearance=reelBadgeAppearance(person,colors,flow.enabled,active);
 return <ProfileBadge variant="admin" compact {...appearance}/>;
}
export default function ReelAvatar({person,emoji,active=false,size=42}){
 const variant=person?.moment_badge;
 return <span className="reel-portrait">
  <Avatar user={person} size={size} active={false} showBadge={false}/>
  {emoji&&<span className="reel-portrait-emoji" role="img" aria-label={'Note emoji '+emoji}>{emoji}</span>}
  {variant==='admin'?<AdminBadge person={person} active={active}/>:variant?<ProfileBadge variant={variant} compact active={active}/>:null}
 </span>;
}
