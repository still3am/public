import AutoRecover from "@/components/AutoRecover";
import {FIRST_RECAP_YEAR, releasedRecapYear} from '@/lib/recapRelease';
import {Link, Navigate, useNavigate, useParams, useSearchParams} from 'react-router-dom';
import {useAuth} from '@/lib/AuthContext';
import {useRecapData} from '@/hooks/useRecapData';
import {recapSelection} from '@/lib/recapPresentation';
import {PersonalMixContent} from '@/components/home/MadeForYou';
import ShareRecap from '@/components/home/ShareRecap';
import '@/components/home/recap.css';

export default function RecapPlaylist({period}) {
  const {value} = useParams();
  const [params] = useSearchParams();
  if (period === 'year' && (Number(value) < FIRST_RECAP_YEAR || Number(value) > releasedRecapYear())) return <Navigate to="/recap" replace />;
  if (period === 'year' && params.get('view') !== 'playlist' && recapSelection(period, value)) {
    return <Navigate to={'/recap/' + value} replace />;
  }
  return <RecapPlaylistContent period={period} value={value} />;
}

function RecapPlaylistContent({period, value}) {
  const {user} = useAuth();
  const navigate = useNavigate();
  const selection = recapSelection(period, value);
  const {mix, error, retry} = useRecapData(user?.id, selection);
  const back = () => window.history.state?.idx > 0 ? navigate(-1) : navigate('/recap');
  if (!selection) return <div className="recap-route-status"><h1>This recap could not be found</h1><Link to="/recap">Back to Recap</Link><Link to="/recap/all">All-time recap</Link></div>;
  if (!user?.id) return <div className="recap-route-status"><h1>Your listening recap</h1><p>Sign in to see your own listening history.</p><Link className="playlist-action" to={'/login?returnTo='+encodeURIComponent(period==='all'?'/recap/all':'/recap/'+period+'/'+value+(period==='year'?'?view=playlist':''))}>Sign in</Link><Link to="/">Home</Link></div>;
  if (error) return <div className="py-16 text-center"><p>Your recap could not load.</p><AutoRecover scope="RecapPlaylist.jsx1543" run={retry}/></div>;
  if (!mix) return <div className="recap-route-status" role="status">Preparing your Recap…</div>;
  const now = new Date();
  const destination = next => '/recap/' + period + '/' + next + (period === 'year' ? '?view=playlist' : '');
  const key = user.id + ':' + period + ':' + (value || '');
  return <PersonalMixContent key={key} uid={user.id} mix={mix} onBack={back} headerExtra={<div className="flex flex-wrap justify-center items-center gap-3 mt-4">
    {period !== 'all' && <label className="recap-period-control">{period === 'month' ? 'Choose month' : 'Choose year'}
      <input aria-label={period === 'month' ? 'Recap month' : 'Recap year'} type={period === 'month' ? 'month' : 'number'}
        min={period === 'month' ? '2020-01' : FIRST_RECAP_YEAR} max={period === 'month' ? now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2,'0') : releasedRecapYear()}
        value={value} onChange={event => {if (recapSelection(period, event.target.value)) navigate(destination(event.target.value), {replace:true});}} />
    </label>}
    {releasedRecapYear() ? <Link className="playlist-action" to={period === 'year' ? '/recap/' + value : '/recap'}>Recap story</Link> : <Link className="playlist-action" to={period==='all'?'/recap/month/'+now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0'):'/recap/all'}>{period==='all'?'Monthly recap':'All-time recap'}</Link>}
    <ShareRecap key={key} mix={mix} />
  </div>} />;
}
