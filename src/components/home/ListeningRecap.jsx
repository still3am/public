import { Link } from 'react-router-dom';
import MotionGradient from '@/components/MotionGradient';
import Logo from '@/components/Logo';
import { PUBLIC_RECAP_FLOW } from '@/lib/recapPresentation';
import './recap.css';

const fallback = PUBLIC_RECAP_FLOW;

export default function ListeningRecap({ user }) {
  if (!user) return null;
  const colors = (user.profile_background_colors || []).filter((color) => /^#[0-9a-f]{6}$/i.test(color)).slice(0, 5);
  const year = new Date().getFullYear();
  return <section className="home-section home-recap-entry" aria-label="Your PUBLIC Recap">
    <Link to="/recap" className="home-recap-link">
      <MotionGradient colors={colors.length ? colors : fallback} motion={user.profile_background_motion === 'still' ? 'still' : 'flow'} pauseWhenCovered className="home-recap-flow" />
      <span className="home-recap-copy">
        <Logo width="82px" />
        <strong>Your year<br />in music.</strong>
        <span>Your minutes. Your artists. Your Recap.</span>
        <span className="home-recap-open hidden">Open Recap</span>
      </span>
      <span className="home-recap-year" aria-hidden="true"><span>{year}</span><span className="home-recap-year-caption hidden">PUBLIC RECAP</span></span>
      
    </Link>
  </section>;
}