import {Link} from 'react-router-dom';
import {MessageCircle} from 'lucide-react';
import {useMessagesUnread} from '@/hooks/useMessagesUnread';
import {useAuth} from '@/lib/AuthContext';

export default function MessageEntry({targetId, className='',size=21}){
 const {user}=useAuth(),unread=useMessagesUnread();
 if(!user?.id||user.disabled||user.is_blocked)return null;
 const own=!targetId||targetId===user.id;
 const to=own?'/messages':'/messages?'+new URLSearchParams({with:targetId}).toString();
 return <Link className={className+' public-message-entry relative'} to={to} aria-label={own?(unread?unread+' unread conversations':'Messages'):'Message this listener'} title={own?'Messages':'Message'}><MessageCircle size={size} strokeWidth={1.9} aria-hidden="true"/>{own&&unread>0&&<span className="public-message-dot" aria-hidden="true">{unread>99?'99+':unread}</span>}</Link>;
}
