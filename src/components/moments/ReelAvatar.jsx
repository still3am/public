import {useQuery} from '@tanstack/react-query';
import {base44} from '@/api/base44Client';
import Avatar from '@/components/Avatar';
import ProfileBadge from '@/components/profile/AdminProfileBadge';
import {usePlaybackAppearance} from '@/context/PlaybackAppearanceContext';
import {useCoverPalette} from '@/hooks/useCoverPalette';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import {reelBadgeAppearance} from '@/lib/reelBadgeAppearance';

function AdminBadge({person,active}){
 const flow=usePlaybackAppearance();
 const trackId=(person.profile_background_mode||'auto')==='auto'?person.featured_track_id:'';
 const {data:artwork=''}=useQuery({
  queryKey:['reel-badge-cover',trackId],enabled:!!trackId&&active,staleTime:300000,retry:false,
  queryFn:async()=>{
   const page=await base44.entities.Track.filter({id:trackId},'-created_date',1);
   return (Array.isArray(page)?page:page?.items||[])[0]?.cover_art_url||'';
  },
 });
 const cover=useCoverUrl(artwork);
 const {colors}=useCoverPalette(cover);
 const appearance=reelBadgeAppearance(person,colors,flow.enabled,active);
 return <ProfileBadge variant="admin" compact {...appearance}/>;
}
export default function ReelAvatar({person,emoji,active=false}){
 const variant=person?.moment_badge;
 return <span className="reel-portrait">
  <Avatar user={person} size={42} active={false} showBadge={false}/>
  {emoji&&<span className="reel-portrait-emoji" role="img" aria-label={'Note emoji '+emoji}>{emoji}</span>}
  {variant==='admin'?<AdminBadge person={person} active={active}/>:variant?<ProfileBadge variant={variant} compact active={active}/>:null}
 </span>;
}
