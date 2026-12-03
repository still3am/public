import {Link} from 'react-router-dom';
import {ArrowUpRight, Disc3} from 'lucide-react';
import MotionGradient from '@/components/MotionGradient';
import {flowColors} from '@/lib/flowArtwork';
import './recap.css';

const fallback = flowColors('annual recap');

export default function ListeningRecap({user}) {
  if (!user) return null;
  const colors = (user.profile_background_colors || []).filter(color => /^#[0-9a-f]{6}$/i.test(color)).slice(0, 5);
  const year = new Date().getFullYear();
  return <section className="home-section home-recap-entry" aria-label="Your PUBLIC Recap">
    <Link to="/recap" className="home-recap-link">
      <MotionGradient colors={colors.length ? colors : fallback} motion={user.profile_background_motion === 'still' ? 'still' : 'flow'} pauseWhenCovered className="home-recap-flow" />
      <span className="home-recap-art" aria-hidden="true"><Disc3 /></span>
      <span className="home-recap-copy"><strong>Your {year} Recap</strong><span>Minutes listened, top album, and top song</span></span>
      <span className="home-recap-open"><span>Open Recap</span><ArrowUpRight size={18} /></span>
    </Link>
  </section>;
}
