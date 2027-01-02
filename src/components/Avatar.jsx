import {AVATAR_PRESETS} from "@/lib/avatarPresets";
import "./pfp-boy.css";
import ProfileBadge from "@/components/profile/AdminProfileBadge";
import ProfileMedia from "@/components/ProfileMedia";
import {withPresetAvatar} from "@/lib/nativeAvatar";
import {useEffect,useState} from "react";
/** @param {any} props */
export default function Avatar(props) {
 const commentId=props.user?.moment_comment_id;
 const { user } = props;
 const resolved=withPresetAvatar(user);
 const picture=<AvatarPicture {...props} user={resolved} key={avatarPictureKey(resolved)}/>;
 const badge = props.showBadge === false ? null : user?.moment_badge || (
   user?.friends_family_badge === true ? "friends_family" :
   user?.is_public_admin === true || user?.role === "admin" ? "admin" :
   user?.is_artist === true || user?.creator_role === "artist" ? "artist" :
   user?.creator_role === "uploader" ? "uploader" : null
 );
 const badgeProps=badge?{variant:badge,compact:true,colors:props.user.profile_background_colors,motion:props.user.profile_background_motion,speed:props.user.profile_background_speed,active:props.active!==false}:null;
 if(commentId)return <span data-moment-comment-id={commentId} className={badge?"moment-author-avatar moment-comment-avatar":""} style={badge?undefined:{display:'contents'}}>{picture}{badge&&<ProfileBadge {...badgeProps}/>}</span>;
 if(!badge)return picture;
 return <span className={props.user?.moment_badge ? "moment-author-avatar public-badged-avatar" : "public-badged-avatar"}>{picture}<ProfileBadge {...badgeProps}/></span>;
}

// The resolved asset identity owns error state. Recycled list rows and new
// uploads cannot inherit another image's failed decode.
function avatarPictureKey(user){
 return JSON.stringify([user?.user_id||user?.id||"",user?.avatar_url||"",user?.avatar_video_url||"",user?.avatar_gif_url||""]);
}
function watchAvatarReconnect(failed,defaultFailed,recover,target){
 if(!failed&&!defaultFailed)return;
 target.addEventListener("online",recover);
 return ()=>target.removeEventListener("online",recover);
}
function AvatarPicture({user,size=40,className="",motion=false,active=true,loading=undefined}){
 const [failed,setFailed]=useState(false);
 const [defaultFailed,setDefaultFailed]=useState(false);
 useEffect(()=>watchAvatarReconnect(failed,defaultFailed,()=>{setFailed(false);setDefaultFailed(false);},window),[failed,defaultFailed]);
 if(!user)return null;
 const style={width:size,height:size,flexShrink:0,aspectRatio:"1 / 1",borderRadius:"50%",overflow:"hidden"};
 const name=user.display_name||user.full_name||"?";
 const isHeadphones=typeof user.avatar_url==="string"&&user.avatar_url.split(/[?#]/)[0].endsWith("/avatars/default-headphones.webp");
 const gallery=AVATAR_PRESETS.find(item=>item.url===user.avatar_url);
 const galleryGif=gallery?.gifUrl,galleryVideo=gallery?.videoUrl;
 if((galleryGif||galleryVideo)&&!failed)return <ProfileMedia src={user.avatar_url} gifSrc={galleryGif} videoSrc={galleryVideo} active={active} style={style} className={"rounded-full "+className} onError={()=>setFailed(true)}/>;
 if(user.avatar_url&&!isHeadphones&&!failed&&user.avatar_gif_url)return <ProfileMedia src={user.avatar_url} gifSrc={user.avatar_gif_url} active={active} style={style} className={"rounded-full "+className} onError={()=>setFailed(true)}/>;
 if(user.avatar_url&&!isHeadphones&&!failed&&motion&&user.avatar_video_url)return <ProfileMedia src={user.avatar_url} videoSrc={user.avatar_video_url} active={active} style={style} className={"rounded-full "+className} onError={()=>setFailed(true)}/>;
 if(motion&&user.avatar_url&&!isHeadphones&&!failed)return <ProfileMedia src={user.avatar_url} active={active} style={style} className={"rounded-full "+className} onError={()=>setFailed(true)}/>;
 if(user.avatar_url&&!isHeadphones&&!failed)return <img src={user.avatar_url} alt="" loading={loading} onError={()=>setFailed(true)} style={{...style,objectFit:"cover"}} className={"rounded-full "+className}/>;
 if(!defaultFailed)return <span style={style} className={"pfp-boy rounded-full "+className} data-active={active?"true":"false"}><img className="pfp-boy-base" src="/avatars/default-headphones.webp" alt="" onError={()=>setDefaultFailed(true)}/><span className="pfp-boy-head-clear" aria-hidden="true"/><img className="pfp-boy-head" src="/avatars/default-headphones.webp" alt="" aria-hidden="true"/></span>;
 return <div style={{...style,fontSize:Math.max(11,(typeof size==="number"?size:40)*.4)}} className={"rounded-full bg-foreground/10 grid place-items-center font-semibold text-foreground/70 shrink-0 "+className}>{name.trim().charAt(0)||"?"}</div>;
}
