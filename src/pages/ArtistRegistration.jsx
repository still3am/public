import {BrandMark} from '@/components/Logo';
import {useAuth} from '@/lib/AuthContext';
import {Link} from 'react-router-dom';
import {creatorType} from '@/lib/creatorAccess';
import ArtistApplicationForm from '@/components/artist/ArtistApplicationForm';
import './upload-studio.css';
import '@/components/artist/artist-application.css';
export default function ArtistRegistration(){
 const {user,isLoadingAuth,checkUserAuth}=useAuth();
 if(isLoadingAuth)return <p role="status" className="upload-empty">Opening artist registration…</p>;
 if(!user)return <div className="upload-redesign upload-empty"><h1>Join <BrandMark/> as an artist.</h1><p>Sign in before applying.</p><Link to="/profile">Go to profile</Link></div>;
 if(['admin','artist'].includes(creatorType(user)))return <div className="upload-redesign upload-empty"><h1>{creatorType(user)==='admin'?'You already have creator access.':'You’re an approved artist.'}</h1><Link className="upload-primary" to="/upload">Upload music</Link></div>;
 return <ArtistApplicationForm key={user.id} user={user} onApproved={checkUserAuth}/>;
}
