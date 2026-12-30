import AutoRecover from "@/components/AutoRecover";
import {FIRST_RECAP_YEAR, releasedRecapYear} from '@/lib/recapRelease';
import {useEffect} from 'react';
import {Link, useNavigate, useParams} from 'react-router-dom';
import {ArrowLeft} from 'lucide-react';
import {useAuth} from '@/lib/AuthContext';
import {recapSelection} from '@/lib/recapPresentation';
import {useRecapData} from '@/hooks/useRecapData';
import AnnualRecap from '@/components/home/AnnualRecap';
import Logo from '@/components/Logo';
import '@/components/home/recap.css';

export default function RecapPage() {
  const {user} = useAuth();
  const {year: routeYear} = useParams();
  const navigate = useNavigate();
  const releasedYear = releasedRecapYear();
  const year = routeYear || String(releasedYear??FIRST_RECAP_YEAR);
  const now=new Date(),month=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
  const selection = releasedYear && Number(year) >= FIRST_RECAP_YEAR && Number(year) <= releasedYear
    ? recapSelection('year', year) : null;
  const data = useRecapData(user?.id, selection, true);
  const exit = () => window.history.state?.idx > 0 ? navigate(-1) : navigate('/');
  useEffect(() => { window.scrollTo(0, 0); }, [year]);

  if (data.mix) return <AnnualRecap key={user.id + ':' + year} user={user} year={year} mix={data.mix} onClose={exit} />;

  return <main className="annual-recap annual-recap-status" aria-label="PUBLIC Recap">
    <header className="annual-recap-header">
      <span className="annual-recap-brand"><Logo width={82}/><span>Recap</span></span>
      <Link to="/" className="annual-recap-exit"><ArrowLeft size={18} /> Home</Link>
    </header>
    <div className="annual-recap-status-body">
      {!selection ? <><h1>{releasedYear?'Recap unavailable':'Your year is still being written.'}</h1><p>{releasedYear?'Choose an available recap.':'PUBLIC Recap arrives in December 2027. Keep listening to build your story.'}</p><div className="recap-status-links">{releasedYear?<><Link className="annual-recap-exit" to={'/recap/month/'+month}>Monthly recap</Link><Link className="annual-recap-exit" to="/recap/all">All-time recap</Link><Link className="annual-recap-exit" to={'/recap/'+releasedYear}>Latest annual recap</Link></>:<Link className="annual-recap-exit" to="/">Explore PUBLIC</Link>}</div></> :
       !user?.id ? <><h1>Your Recap</h1><p>Sign in to see your own listening history.</p><Link className="annual-recap-exit" to={'/login?returnTo='+encodeURIComponent('/recap/'+year)}>Sign in</Link></> :
       data.error ? <><h1>Your Recap couldn’t load</h1><AutoRecover scope="RecapPage.jsx1680" run={data.retry}/></> :
       <p role="status">Preparing your Recap…</p>}
    </div>
  </main>;
}
