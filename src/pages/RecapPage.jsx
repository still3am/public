import {FIRST_RECAP_YEAR, releasedRecapYear} from '@/lib/recapRelease';
import {useEffect} from 'react';
import {Link, useNavigate, useParams} from 'react-router-dom';
import {ArrowLeft, Loader2} from 'lucide-react';
import {useAuth} from '@/lib/AuthContext';
import {recapSelection} from '@/lib/recapPresentation';
import {useRecapData} from '@/hooks/useRecapData';
import AnnualRecap from '@/components/home/AnnualRecap';
import publicWordmark from '@/assets/public-wordmark.svg';

export default function RecapPage() {
  const {user} = useAuth();
  const {year: routeYear} = useParams();
  const navigate = useNavigate();
  const releasedYear = releasedRecapYear();
  const year = routeYear || String(releasedYear);
  const selection = releasedYear && Number(year) >= FIRST_RECAP_YEAR && Number(year) <= releasedYear
    ? recapSelection('year', year) : null;
  const data = useRecapData(user?.id, selection, true);
  const exit = () => window.history.state?.idx > 0 ? navigate(-1) : navigate('/');
  useEffect(() => { window.scrollTo(0, 0); }, [year]);

  if (data.mix) return <AnnualRecap key={user.id + ':' + year} user={user} year={year} mix={data.mix} onClose={exit} />;

  return <main className="annual-recap annual-recap-status" aria-label="PUBLIC Recap">
    <header className="annual-recap-header">
      <span className="annual-recap-brand"><img src={publicWordmark} width={82} height={17} alt="PUBLIC." /><span>Recap</span></span>
      <Link to="/" className="annual-recap-exit"><ArrowLeft size={18} /> Home</Link>
    </header>
    <div className="annual-recap-status-body">
      {!selection ? <><h1>Recap unavailable</h1><Link to="/recap">Open this year’s Recap</Link></> :
       data.error ? <><h1>Your Recap couldn’t load</h1><button type="button" className="chrome-button" onClick={data.retry}>Try again</button></> :
       <div role="status"><Loader2 className="motion-safe:animate-spin" aria-hidden="true" /> Loading your Recap</div>}
    </div>
  </main>;
}
