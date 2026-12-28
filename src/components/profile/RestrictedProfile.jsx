import { useNavigate } from "react-router-dom";
import { LockKeyhole } from "lucide-react";
import Avatar from "@/components/Avatar";
import MessageEntry from "@/components/messages/MessageEntry";
import "./restricted-profile.css";

export default function RestrictedProfile({ profile = null, blocked = false }) {
  const navigate = useNavigate();
  if (blocked) profile = undefined;
  const name = profile?.display_name || profile?.full_name;
  return <section className="restricted-profile-page" aria-label={blocked ? "Profile unavailable" : "Private profile"}>
    <div className="restricted-profile-card">
      <div className="restricted-profile-tape" aria-hidden="true">
        <span>{Array.from({length:6},(_,i)=><span key={i}><LockKeyhole size={11}/>{blocked?'PROFILE UNAVAILABLE':'PRIVATE PROFILE'}</span>)}</span>
      </div>
      <div className="restricted-profile-content">
        {profile ? <Avatar user={profile} motion size={64} showBadge={false} /> : <span className="restricted-profile-lock"><LockKeyhole size={27}/></span>}
        <h1>{name || (blocked ? "Profile unavailable" : "Private profile")}</h1>
        {profile?.username && <p className="restricted-profile-username">@{profile.username}</p>}
        <p>{blocked ? "This profile is unavailable because of a block." : "This user’s profile is private. Their data and statistics are hidden."}</p>
        {!blocked&&profile&&(profile.user_id||profile.id)&&<MessageEntry targetId={profile.user_id||profile.id} className="home-message-entry" size={20}/>}
        <button type="button" onClick={()=>window.history.state?.idx>0?navigate(-1):navigate('/search')}>Back</button>
      </div>
    </div>
  </section>;
}
