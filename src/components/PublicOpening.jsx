import Logo from '@/components/Logo';
import './public-opening.css';

/** Intentional, motion-safe feedback while the signed-in session is checked.
 * Never reports progress we cannot measure and never hides an authentication error. */
export default function PublicOpening({message='Opening PUBLIC…'}){
 return <div role="status" aria-live="polite" className="public-opening">
   <div className="public-opening-mark" aria-hidden="true"><Logo compact width={44} label=""/></div>
   <div className="public-opening-line" aria-hidden="true"><span/></div>
   <p>{message}</p>
 </div>
}