import Logo from '@/components/Logo';
import './public-opening.css';

// The opening screen deliberately uses only neutral PUBLIC branding. A
// listener's palette and a visited profile's palette never tint authentication.
export default function PublicOpening({message='Opening PUBLIC…'}){
 return <div role="status" aria-live="polite" className="public-opening">
   <div className="public-opening-mark" aria-hidden="true"><Logo width={148} label=""/></div>
   <p>{message}</p>
 </div>
}
