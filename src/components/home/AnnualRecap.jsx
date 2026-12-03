import {useEffect, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import {AnimatePresence, motion, useReducedMotion} from 'framer-motion';
import {ArrowLeft, ChevronLeft, ChevronRight, Clock3, Disc3, Music2, Pause, Play, RotateCcw} from 'lucide-react';
import {usePlayer} from '@/context/PlayerContext';
import {useCoverPalette} from '@/hooks/useCoverPalette';
import {albumUrl} from '@/lib/albumModel';
import {flowColors} from '@/lib/flowArtwork';
import {reportActionError} from '@/lib/actionError';
import MotionGradient from '@/components/MotionGradient';
import Logo from '@/components/Logo';
import ShareRecap from './ShareRecap';
import './annual-recap.css';

const labels = ['Minutes listened', 'Top album', 'Top song'];
const chapterIcons = [Clock3, Disc3, Music2];
const format = new Intl.NumberFormat();
const fallback = flowColors('annual recap');

function ListeningMinutes({seconds, reduced}) {
  const [total, setTotal] = useState(reduced ? seconds : 0);
  useEffect(() => {
    if (reduced || !seconds) {
      setTotal(seconds);
      return;
    }
    let frame;
    const start = performance.now();
    const paint = now => {
      const progress = Math.min(1, (now - start) / 1050);
      setTotal(seconds * (1 - Math.pow(1 - progress, 3)));
      if (progress < 1) frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [seconds, reduced]);
  if (!seconds) return <p>Start listening on PUBLIC to see your minutes here.</p>;
  const minutes = Math.floor(seconds / 60);
  return <><span className="sr-only">{minutes ? format.format(minutes) + ' minutes' : 'Under a minute'}</span>
    <strong aria-hidden="true" className="annual-recap-number">{minutes ? format.format(Math.floor(total / 60)) : '<1'}</strong>
    <p aria-hidden="true">minutes on PUBLIC</p></>;
}

function ListeningTimeline({months, year}) {
  const peak = Math.max(...months);
  if (!peak) return null;
  const monthNames = new Intl.DateTimeFormat(undefined, {month: 'long'});
  const peakMonth = monthNames.format(new Date(Number(year), months.indexOf(peak), 1));
  return <div className="annual-recap-timeline">
    <div className="annual-recap-timeline-caption"><strong>Listening by month</strong><span>Peak month: {peakMonth}</span></div>
    <ol className="annual-recap-months" aria-label="Listening time by month">
      {months.map((seconds, index) => {
        const date = new Date(Number(year), index, 1);
        const name = monthNames.format(date);
        const minutes = seconds && seconds < 60 ? '<1' : format.format(Math.floor(seconds / 60));
        return <li key={name} aria-label={name + ': ' + minutes + ' minutes'} title={name + ': ' + minutes + ' min'} data-peak={seconds === peak}>
          <span className="annual-recap-month-track" aria-hidden="true"><i style={{'--month-height':seconds / peak * 100 + '%', '--month-index':index}} /></span>
          <span aria-hidden="true">{new Intl.DateTimeFormat(undefined, {month: 'narrow'}).format(date)}</span>
        </li>;
      })}
    </ol>
  </div>;
}

function Cover({item, className = ''}) {
  return <div className={'annual-recap-cover ' + className}>
    {item?.cover_art_url ? <img src={item.cover_art_url} alt="" /> : <Disc3 aria-hidden="true" />}
  </div>;
}

export default function AnnualRecap({user, mix, year, onClose}) {
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const direction = useRef(1);
  const gesture = useRef(null);
  const reduced = useReducedMotion();
  const player = usePlayer();
  const {seconds, monthlySeconds, albums, topSong} = mix.recap;
  const album = albums[0];
  const item = page === 1 ? album : page === 2 ? topSong : null;
  const {colors: albumColors} = useCoverPalette(album?.cover_art_url);
  const {colors: songColors} = useCoverPalette(topSong?.cover_art_url);
  const colors = page === 1 ? albumColors : songColors;
  const profile = (user.profile_background_colors || []).filter(color => /^#[0-9a-f]{6}$/i.test(color)).slice(0, 5);
  const palette = item ? colors.length ? colors.slice(0,5) : fallback : profile.length ? profile : fallback;
  const playing = !!topSong && player.currentTrack?.id === topSong.id && player.isPlaying;
  const minutes = Math.floor(seconds / 60);
  const now = new Date();
  const month = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const story = {year, label: labels[page], item, albums: page === 1 && expanded ? albums.slice(0,5) : [], metric: page === 0 ? seconds ? (minutes ? format.format(minutes) : '<1') + ' minutes' : 'Your listening starts here' : item ? page === 1 ? (item.seconds < 60 ? '<1' : format.format(Math.floor(item.seconds / 60))) + ' minutes' : format.format(item.recap_plays) + ' plays' : 'Keep listening on PUBLIC'};

  function go(next) {
    if (next < 0 || next >= labels.length || next === page) return;
    direction.current = next > page ? 1 : -1;
    setExpanded(false);
    setPage(next);
  }
  async function play() {
    try {
      if (player.currentTrack?.id === topSong.id) player.togglePlay();
      else await player.playTrackAt([topSong], 0);
    } catch (error) {
      reportActionError(error, 'This song could not play. Try again.');
    }
  }

  return <main className="annual-recap" aria-label={year + ' PUBLIC Recap'} data-scene={page} tabIndex={0}
    onKeyDown={event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.target.closest('[role="dialog"]')) return;
      if (event.key === 'Escape') {onClose(); return;}
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {event.preventDefault(); go(page + (event.key === 'ArrowRight' ? 1 : -1));}
    }}
    onTouchStart={event => {gesture.current = event.touches.length === 1 && !event.target.closest('button,a') ? [event.touches[0].clientX,event.touches[0].clientY] : null;}}
    onTouchCancel={() => {gesture.current = null;}}
    onTouchEnd={event => {
      const start = gesture.current;
      gesture.current = null;
      if (!start) return;
      const touch = event.changedTouches[0], x = touch.clientX-start[0], y = touch.clientY-start[1];
      if (Math.abs(x) > 48 && Math.abs(x) > Math.abs(y)*1.4) go(page+(x<0?1:-1));
    }}>
    <AnimatePresence initial={false}>
      <motion.div key={page + ':' + palette.join(',')} className="annual-recap-flow" aria-hidden="true"
        style={{'--recap-hue':palette[0]}} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
        transition={{duration:reduced ? 0 : .55, ease:'easeInOut'}}>
        <MotionGradient colors={palette} motion={reduced || (!item && user.profile_background_motion === 'still') ? 'still' : 'flow'} pauseWhenCovered />
      </motion.div>
    </AnimatePresence>
    <header className="annual-recap-header">
      <div className="annual-recap-brand"><Logo width="78px" /> <span>Recap</span></div>
      <span className="annual-recap-edition">{year}</span>
      <button type="button" className="annual-recap-exit" onClick={onClose}><ArrowLeft size={18} /> <span>Back</span></button>
    </header>
    <AnimatePresence mode="wait" initial={false} custom={direction.current}>
      <motion.div key={page} className="annual-recap-scene" custom={direction.current}
        variants={{enter: sign => ({opacity:0,x:reduced?0:sign*24}), center:{opacity:1,x:0}, leave:sign => ({opacity:0,x:reduced?0:sign*-24})}}
        initial="enter" animate="center" exit="leave" transition={{duration: reduced ? .11 : .27, ease:'easeOut'}}>
        <div className="annual-recap-copy">
          <h1>{labels[page]}</h1>
          {page === 0 ? <><ListeningMinutes seconds={seconds} reduced={reduced} /><ListeningTimeline months={monthlySeconds} year={year} /></> : item ? <>
            {page === 1 && expanded ? <ol className="annual-recap-ranking" aria-label="Top albums">
              {albums.slice(0,5).map(record => <li key={record.key}><Cover item={record} /><Link to={albumUrl(record)}>{record.title}<small>{record.artist}</small></Link><span>{record.seconds < 60 ? '<1' : format.format(Math.floor(record.seconds/60))} min</span></li>)}
            </ol> : <><h2>{item.title}</h2><p>{item.artist || item.uploader_name}</p><strong className="annual-recap-metric">{story.metric}</strong></>}
            {page === 1 && albums.length > 1 && <button type="button" className="chrome-button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Hide Top Albums' : 'See Top Albums'}</button>}
            {page === 2 && <button type="button" className="chrome-button" onClick={play}>{playing ? <Pause size={17} /> : <Play size={17}/>} {playing ? 'Pause' : 'Play song'}</button>}
          </> : <p>{page === 1 ? 'Albums with tracked listening time will appear here.' : 'Play a song to build your ranking.'}</p>}
        </div>
        <div className={'annual-recap-visual' + (expanded ? ' is-expanded' : '') + (page===2 && playing ? ' is-playing' : '')} aria-hidden="true">
          {page === 0 ? <div className="annual-recap-clock"><div className="annual-recap-clock-core"><span>{year}</span><Clock3 /></div></div> : item ? <>
            {page === 1 && albums.slice(1,5).map((record,index) => <Cover key={record.key} item={record} className={'recap-fan recap-fan-' + index} />)}
            {page === 2 && <div className="annual-recap-vinyl" />}
            <Cover item={item} className="recap-main-art" />
          </> : <Music2 className="annual-recap-empty" />}
        </div>
      </motion.div>
    </AnimatePresence>
    <nav className="annual-recap-chapters" aria-label="Recap chapters">
      {labels.map((label,index) => {
        const Icon = chapterIcons[index];
        return <button key={label} type="button" aria-current={page===index?'step':undefined} onClick={() => go(index)}>
          <Icon size={19} aria-hidden="true" />
          <span>{label}</span>
        </button>;
      })}
    </nav>
    <footer className="annual-recap-footer">
      <ShareRecap key={page + ':' + expanded} mix={{...mix,palette}} story={story} />
      <div className="annual-recap-more">
        {mix.tracks.length > 0 && <Link to={'/recap/year/' + year + '?view=playlist'}>Recap playlist</Link>}
        <Link to={'/recap/month/' + month}>Monthly recap</Link>
        <Link to="/recap/all">All-time recap</Link>
      </div>
      <div className="annual-recap-nav">
        <button type="button" className="chrome-button annual-recap-icon" disabled={page===0} aria-label="Previous screen" onClick={() => go(page-1)}><ChevronLeft /></button>
        <button type="button" className="chrome-button annual-recap-icon" aria-label={page === 2 ? "Replay Recap" : "Next screen"} onClick={() => go(page === 2 ? 0 : page + 1)}>{page === 2 ? <RotateCcw size={19} /> : <ChevronRight />}</button>
      </div>
    </footer>
  </main>;
}
