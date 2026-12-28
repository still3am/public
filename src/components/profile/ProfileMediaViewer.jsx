import AutoRecover from "@/components/AutoRecover";
import * as Dialog from "@radix-ui/react-dialog";
import { QRCodeSVG } from "qrcode.react";
import { X, UserPlus, UserCheck, Share2, Link2, QrCode, Image } from "lucide-react";
import { copyText, shareLink } from "@/lib/shareLink";
import { useAuth } from "@/lib/AuthContext";
import { base44 } from "@/api/base44Client";
import { readProfileRelationship } from "@/lib/profileSummary";
import { requestFollowState as setFollowState, followError } from "@/lib/followActions";
import { usePendingFollows } from "@/hooks/usePendingFollows";
import { useEffect, useRef, useState } from "react";
import { ImageOff, Play, Pause, Volume2, VolumeX } from "lucide-react";
import { useCoverUrl } from "@/hooks/useCoverUrl";
import { usePlayer } from "@/context/PlayerContext";
import { profileViewerMedia } from "@/lib/profileViewerMedia";
import "./profile-media-viewer.css";

export default function ProfileMediaViewer({ profile, profileId, isOwn, onClose, onReturnFocus }) {
  const media = profileViewerMedia(profile);
  const poster = useCoverUrl(media.poster);
  const {user}=useAuth();
  const uid=user?.id, target=profileId || profile?.id;
  const canFollow=!!uid && !!target && !isOwn && uid!==target;
  const url=new URL("/profile/"+encodeURIComponent(target),window.location.origin).href;
  const [qr,setQR]=useState(false);
  const [following,setFollowing]=useState(null);
  const pendingFollows=usePendingFollows(uid),followPending=!following&&pendingFollows.isPending(target);
  const [busy,setBusy]=useState(false);
  const [message,notify]=useState("");
  const lock=useRef(false);
  useEffect(()=>{
    if(!canFollow)return;
    let alive=true;
    setFollowing(null);
    readProfileRelationship(uid,target).then(value=>{if(alive)setFollowing(value)}).catch(()=>{});
    const sync=({detail})=>{if(alive&&detail?.uid===uid&&detail?.followingId===target&&typeof detail.following==="boolean"){setFollowing(detail.following);notify("");}};
    window.addEventListener("follows:changed",sync);
    return ()=>{alive=false;window.removeEventListener("follows:changed",sync);};
  },[uid,target,canFollow]);

  async function follow(){
    if(lock.current||!canFollow)return;
    lock.current=true;setBusy(true);notify("");
    try{
      const current=following??await readProfileRelationship(uid,target,true);
      if(following===null && current){setFollowing(true);return}
      const result=await setFollowState(base44,uid,target,!current);
      setFollowing(result.following);
      window.dispatchEvent(new CustomEvent("follows:changed",{detail:{uid,followingId:target,following:result.following}}));
      if(result.changed&&result.following)base44.entities.Notification.create({user_id:target,type:"new_follower",actor_id:uid}).catch(()=>{});
    }catch(error){notify(followError(error))}
    finally{lock.current=false;setBusy(false)}
  }

  async function send(copy){
    notify("");
    try{
      if(copy){await copyText(url);notify("Link copied")}
      else if(await shareLink({title:name+" on PUBLIC",url})==="copied")notify("Link copied");
    }catch{notify("Couldn’t copy the link.")}
  }
  const player = usePlayer();
  const video = useRef(null), content = useRef(null);
  const [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(false), [muted, setMuted] = useState(false), [playError, setPlayError] = useState("");
  const name = profile?.display_name || profile?.full_name || profile?.username || "PUBLIC member";

  useEffect(() => {
    const element = video.current;
    const hide = () => { if (document.hidden) element?.pause(); };
    document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("visibilitychange", hide);element?.pause(); };
  }, [media.source, attempt]);
  useEffect(() => { if (player?.isPlaying) video.current?.pause(); }, [player?.isPlaying]);
  useEffect(() => { setFailed(false);setPlaying(false);setMuted(false);setPlayError(""); }, [media.source]);

  function toggleVideo() {
    const element = video.current;if (!element) return;setPlayError("");
    if (!element.paused) {element.pause();return;}
    try {const request = element.play();request?.catch(() => {if (video.current === element) setPlayError("Couldn’t play this clip. Tap play to retry.");});}
    catch {setPlayError("Couldn’t play this clip. Tap play to retry.");}
  }

  return <Dialog.Root open onOpenChange={open=>{if(!open)onClose()}}>
    <Dialog.Portal>
      <Dialog.Overlay className="pm-portrait-backdrop"/>
      <Dialog.Content className="pm-portrait" ref={content}
        onCloseAutoFocus={e=>{e.preventDefault();onReturnFocus?.()}}
        onEscapeKeyDown={e=>{if(qr){e.preventDefault();setQR(false)}}}
        onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
        <Dialog.Title className="sr-only">{name}’s profile picture</Dialog.Title>
        <Dialog.Description className="sr-only">View or share this profile. Tap outside the picture to close.</Dialog.Description>
        <Dialog.Close className="pm-portrait-close" aria-label="Close preview"><X size={20}/></Dialog.Close>
        <div className="pm-portrait-photo" hidden={qr}>
          {media.type === "video" ? <video key={media.source + attempt} ref={video} src={media.source} poster={poster || undefined} controls={false} muted={muted} playsInline loop preload="metadata" aria-label={name + " profile clip"} onPlay={() => {setPlaying(true);setPlayError("");player?.pausePlayback?.();}} onPause={() => setPlaying(false)} onVolumeChange={(event) => {setMuted(event.currentTarget.muted);if (!event.currentTarget.muted && !event.currentTarget.paused) player?.pausePlayback?.();}} onError={() => setFailed(true)} /> :
            !failed ? <img key={media.source + attempt} src={(media.type === "gif" ? media.source : poster) || undefined} alt={name + " profile " + (media.type === "gif" ? "GIF" : "photo")} onError={() => setFailed(true)} /> : <ImageOff size={40} aria-hidden="true" />}
          {media.type === "video" && !failed && <div className="profile-media-viewer-controls" role="group" aria-label="Profile clip controls">
            <button type="button" aria-label={playing ? "Pause profile clip" : "Play profile clip"} onClick={toggleVideo}>{playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}</button>
            <button type="button" aria-label={muted ? "Unmute clip sound" : "Mute clip sound"} aria-pressed={muted} onClick={() => {const element = video.current;if (element) {element.muted = !element.muted;setMuted(element.muted);}}}>{muted ? <VolumeX size={21} /> : <Volume2 size={21} />}</button>
          </div>}
          {playError && <p className="profile-media-viewer-play-error" role="alert">{playError}</p>}
          {failed && <div className="profile-media-viewer-error" role="alert"><p>This media couldn’t load.</p><AutoRecover scope="ProfileMediaViewer.jsx4404" run={() => { setFailed(false);setAttempt((value) => value + 1); }}/></div>}

        </div>
        {qr&&<div className="pm-portrait-code"><QRCodeSVG value={url} size={320} level="M" title={name+" profile QR code"}/></div>}
        <div className="pm-portrait-actions">
          {message&&<p role="status">{message}</p>}
          {canFollow&&<button type="button" aria-pressed={!!following} aria-label={followPending?"Cancel pending follow":following?"Unfollow":"Follow"} disabled={busy} onClick={followPending?()=>notify(pendingFollows.cancel(target)?"Pending follow cancelled.":"Follow is syncing. Please wait."):follow}><span>{following?<UserCheck/>:<UserPlus/>}</span>{followPending?"Pending · cancel":following?"Following":"Follow"}</button>}
          <button type="button" onClick={()=>send(false)}><span><Share2/></span>Share</button>
          <button type="button" onClick={()=>send(true)}><span><Link2/></span>Copy link</button>
          <button type="button" aria-pressed={qr} onClick={()=>{video.current?.pause();notify("");setQR(!qr)}}><span>{qr?<Image/>:<QrCode/>}</span>{qr?"Photo":"QR code"}</button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
