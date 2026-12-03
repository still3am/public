import {Link} from 'react-router-dom';
import {ArrowUpRight} from 'lucide-react';
import MotionGradient from '@/components/MotionGradient';
import Logo from '@/components/Logo';
import {PUBLIC_RECAP_FLOW} from '@/lib/recapPresentation';
import './recap.css';

const fallback = PUBLIC_RECAP_FLOW;

export default function ListeningRecap({user}) {
  if (!user) return null;
  const colors = (user.profile_background_colors || []).filter(color => /^#[0-9a-f]{6}$/i.test(color)).slice(0, 5);
  const year = new Date().getFullYear();
  return <section className="home-section home-recap-entry" aria-label="Your PUBLIC Recap">
    <Link to="/recap" className="home-recap-link">
      <MotionGradient colors={colors.length ? colors : fallback} motion={user.profile_background_motion === 'still' ? 'still' : 'flow'} pauseWhenCovered className="home-recap-flow" />
      <span className="home-recap-release" aria-hidden="true">{year}</span>
      <span className="home-recap-copy"><Logo width="75px" /><strong>Your {year} Recap</strong><span>Your listening and the music you came back to</span></span>
      <span className="home-recap-open"><span>Open Recap</span><ArrowUpRight size={18} /></span>
    </Link>
  </section>;
}
