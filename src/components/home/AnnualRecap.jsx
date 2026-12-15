import {BrandMark} from '@/components/Logo';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ChevronRight, Clock3, Disc3, Music2, MoreHorizontal, Pause, Play } from 'lucide-react';
import { usePlayer } from '@/context/PlayerContext';
import { useCoverPalette } from '@/hooks/useCoverPalette';
import { albumUrl } from '@/lib/albumModel';
import { PUBLIC_RECAP_FLOW } from '@/lib/recapPresentation';
import { reportActionError } from '@/lib/actionError';
import MotionGradient from '@/components/MotionGradient';
import publicWordmark from '@/assets/public-wordmark.svg';
import ShareRecap from './ShareRecap';
import './annual-recap.css';

const labels = ['Minutes listened', 'Top albums', 'Top song', 'Top artist', 'Artist by month', 'Your year'];
const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'short' });
const format = new Intl.NumberFormat();
const fallback = PUBLIC_RECAP_FLOW;

function ListeningMinutes({ seconds, reduced }) {
  const [total, setTotal] = useState(reduced ? seconds : 0);
  useEffect(() => {
    if (reduced || !seconds) {
      setTotal(seconds);
      return;
    }
    let frame;
    const start = performance.now();
    const paint = (now) => {
      const progress = Math.min(1, (now - start) / 1050);
      setTotal(seconds * (1 - Math.pow(1 - progress, 3)));
      if (progress < 1) frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [seconds, reduced]);
  if (!seconds) return <p>Start listening on <BrandMark/> to see your minutes here.</p>;
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return <><span className="sr-only">{minutes ? format.format(minutes) + ' minutes' : 'Under a minute'}</span>
    <strong aria-hidden="true" className="annual-recap-number">{minutes ? format.format(Math.floor(total / 60)) : '<1'}</strong>
    <p aria-hidden="true">minutes on <BrandMark/></p>
    {hours > 0 && <span className="recap-listening-equivalent">{format.format(hours)} hr{remaining > 0 ? ' ' + format.format(remaining) + ' min' : ''}</span>}</>;
}

function Cover({ item, className = '' }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const url = item?.cover_art_url;
  return <div className={'annual-recap-cover ' + className}>
    {url && url !== failedUrl ? <img src={url} alt="" decoding="async" onError={() => setFailedUrl(url)} /> : <Disc3 aria-hidden="true" />}
  </div>;
}

export default function AnnualRecap({ user, mix, year, onClose }) {
  const [page, setPage] = useState(0);
  const [albumKey, setAlbumKey] = useState(null);
  const [monthIndex, setMonthIndex] = useState(null);
  const direction = useRef(1);
  const gesture = useRef(null);
  const stageRef = useRef(null);
  const menuRef = useRef(null);
  const reduced = useReducedMotion();
  const player = usePlayer();
  const { seconds, albums, topSong, topArtist, artistByMonth } = mix.recap;
  const album = albums[0];
  const rankedAlbums = albums.slice(0, 5);
  const months = artistByMonth.flatMap((artist, index) => artist ? [{ ...artist, index, month: monthFormat.format(new Date(Number(year), index, 1)) }] : []);
  const selectedAlbum = rankedAlbums.find((record) => record.key === albumKey) || album;
  const selectedMonth = months.find((record) => record.index === monthIndex) || months[0];
  const item = [null, selectedAlbum, topSong, topArtist, selectedMonth, null][page];
  const hasVisual = !!item;
  const collage = page === 1 && selectedAlbum === album && rankedAlbums.length > 1;
  const { colors } = useCoverPalette(item?.cover_art_url);
  const profile = (user.profile_background_colors || []).filter((color) => /^#[0-9a-f]{6}$/i.test(color)).slice(0, 5);
  const palette = item ? colors.length ? colors.slice(0, 5) : fallback : profile.length ? profile : fallback;
  const playing = !!topSong && player.currentTrack?.id === topSong.id && player.isPlaying;
  const minutes = Math.floor(seconds / 60);
  const now = new Date();
  const month = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const time = (value) => (value < 60 ? '<1' : format.format(Math.floor(value / 60))) + ' minutes';
  let metric = '';
  if (page === 2 && topSong) metric = format.format(topSong.recap_plays) + ' plays';
  if (page === 3 && topArtist) metric = topArtist.seconds ? time(topArtist.seconds) : format.format(topArtist.plays) + ' plays';
  const highlights = [
  seconds ? { page: 0, label: labels[0], title: time(seconds) } : null,
  album ? { page: 1, label: 'Top album', title: album.title, image: album.cover_art_url } : null,
  topSong ? { page: 2, label: labels[2], title: topSong.title, image: topSong.cover_art_url } : null,
  topArtist ? { page: 3, label: labels[3], title: topArtist.title, image: topArtist.cover_art_url } : null].
  filter(Boolean);
  const story = {
    year,
    label: labels[page],
    minutes: page === 0 && seconds > 0 ? (minutes ? format.format(minutes) : '<1') : null,
    getSlide: () => stageRef.current?.querySelector('[data-chapter="' + page + '"]'),
  };

  function go(next) {
    if (next < 0 || next >= labels.length || next === page) return;
    direction.current = next > page ? 1 : -1;
    setPage(next);
  }
  async function play() {
    try {
      if (player.currentTrack?.id === topSong.id) player.togglePlay();else
      await player.playTrackAt([topSong], 0);
    } catch (error) {
      reportActionError(error, 'This song could not play. Try again.');
    }
  }

  return <main className="annual-recap" aria-label={year + ' PUBLIC Recap'} data-scene={page} tabIndex={0}
  onKeyDown={(event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || (event.target instanceof Element && event.target.closest('[role="dialog"]'))) return;
    if (event.key === 'Escape') {
      if (menuRef.current?.open) {
        menuRef.current.open = false;
        menuRef.current.querySelector('summary')?.focus();
      } else onClose();
      return;
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {event.preventDefault();go(page + (event.key === 'ArrowRight' ? 1 : -1));}
  }}
  onTouchStart={(event) => {gesture.current = event.touches.length === 1 && event.target instanceof Element && !event.target.closest('button,a') ? [event.touches[0].clientX, event.touches[0].clientY] : null;}}
  onTouchCancel={() => {gesture.current = null;}}
  onTouchEnd={(event) => {
    const start = gesture.current;
    gesture.current = null;
    if (!start) return;
    const touch = event.changedTouches[0],x = touch.clientX - start[0],y = touch.clientY - start[1];
    if (Math.abs(x) > 48 && Math.abs(x) > Math.abs(y) * 1.4) go(page + (x < 0 ? 1 : -1));
  }}>
    <AnimatePresence initial={false}>
      <motion.div key={page + ':' + palette.join(',')} className="annual-recap-flow" data-chapter={page} aria-hidden="true"
      style={{ '--recap-hue': palette[0] }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : .55, ease: 'easeInOut' }}>
        <MotionGradient colors={palette} motion={reduced || !item && user.profile_background_motion === 'still' ? 'still' : 'flow'} pauseWhenCovered />
      </motion.div>
    </AnimatePresence>
    <header className="annual-recap-header">
      <div className="annual-recap-brand"><img src={publicWordmark} width={82} height={17} alt="PUBLIC." /><span>Recap {year}</span></div>
      <div className="annual-recap-header-actions">
        <details key={page} ref={menuRef} className="annual-recap-more">
          <summary className="chrome-button annual-recap-icon" aria-label="More Recap options"><MoreHorizontal size={20} /></summary>
          <div className="recap-options">
            <ShareRecap mix={{ ...mix, palette }} story={story} buttonLabel="Share" />
            {mix.tracks.length > 0 && <Link to={'/recap/year/' + year + '?view=playlist'}>Recap playlist</Link>}
            <Link to={'/recap/month/' + month}>Monthly recap</Link>
            <Link to="/recap/all">All-time recap</Link>
          </div>
        </details>
        <button type="button" className="annual-recap-exit" onClick={onClose}><ArrowLeft size={18} /> <span>Back</span></button>
      </div>
    </header>
    <section ref={stageRef} className="recap-stage" aria-label="Recap story">
    <AnimatePresence mode="wait" initial={false} custom={direction.current} onExitComplete={() => {if (stageRef.current) stageRef.current.scrollTop = 0;}}>
      <motion.div key={page} className="annual-recap-scene" data-chapter={page} data-finale-art={page === 5 && highlights.some((highlight) => highlight.image)} custom={direction.current}
        variants={{ enter: (sign) => ({ opacity: 0, x: reduced ? 0 : sign * 24 }), center: { opacity: 1, x: 0 }, leave: (sign) => ({ opacity: 0, x: reduced ? 0 : sign * -24 }) }}
        initial="enter" animate="center" exit="leave" transition={{ duration: reduced ? .11 : .27, ease: 'easeOut' }}>
        <div className="annual-recap-copy" aria-live="polite">
          <h1>{labels[page]}</h1>
          {page === 0 && <ListeningMinutes seconds={seconds} reduced={reduced} />}
          {page === 1 && (selectedAlbum ? <>
            <ol className="annual-recap-ranking" aria-label="Ranked albums">
              {rankedAlbums.map((record, index) => <li key={record.key}><button type="button" aria-pressed={record === selectedAlbum} onClick={() => setAlbumKey(record.key)}>
                <span className="recap-rank" aria-label={'Rank ' + (index + 1)}>{index + 1}</span><Cover item={record} />
                <span className="recap-row-title">{record.title}<small>{record.artist}</small></span><span className="recap-row-time">{time(record.seconds)}</span>
              </button></li>)}
            </ol>
            <Link data-recap-action className="chrome-button" to={albumUrl(selectedAlbum)} aria-label={'Open album: ' + selectedAlbum.title}>Open album <ChevronRight size={15} /></Link>
          </> : <p>Albums with tracked listening time will appear here.</p>)}
          {page === 2 && (topSong ? <><h2>{topSong.title}</h2><p>{topSong.artist || topSong.uploader_name}</p>
            <div className="recap-playback"><button data-recap-action type="button" className="chrome-button annual-recap-icon" aria-label={playing ? 'Pause song' : 'Play song'} onClick={play}>{playing ? <Pause size={18} /> : <Play size={18} />}</button><strong>{metric}</strong></div>
          </> : <p>Play a song to build your ranking.</p>)}
          {page === 3 && (topArtist ? <><h2>{topArtist.title}</h2><strong className="annual-recap-metric recap-artist-metric">{metric}</strong>
            <Link data-recap-action className="chrome-button recap-artist-link" to={'/artist?name=' + encodeURIComponent(topArtist.title)}>Open artist</Link>
          </> : <p>Your top artist will appear as you listen.</p>)}
          {page === 4 && (selectedMonth ? <>
            <ol className="recap-months" aria-label="Top artist for each month with listening history">
              {months.map((artist) => <li key={artist.index}><button type="button" aria-pressed={artist === selectedMonth} onClick={() => setMonthIndex(artist.index)}>
                <span className="recap-month-name">{artist.month}</span><Cover item={artist} /><span className="recap-row-title">{artist.title}</span>
              </button></li>)}
            </ol>
            <div className="recap-selected-meta">
              <span>{selectedMonth.seconds ? time(selectedMonth.seconds) : format.format(selectedMonth.plays) + ' plays'} in {selectedMonth.month}</span>
              <Link data-recap-action className="chrome-button" to={'/artist?name=' + encodeURIComponent(selectedMonth.title)} aria-label={'Open artist: ' + selectedMonth.title}>Open artist <ChevronRight size={15} /></Link>
            </div>
          </> : <p>Artists will appear here as you listen throughout the year.</p>)}
          {page === 5 && <div className="recap-finale">
            <h2>{year}</h2>
            {highlights.length ? <ul>{highlights.map(({ page: chapter, label, title, image }) =>
                <li key={label}><button type="button" onClick={() => go(chapter)}>
                {image ? <Cover item={{ cover_art_url: image }} className="recap-finale-icon" /> : <span className="recap-finale-icon" aria-hidden="true">{chapter === 0 ? <Clock3 /> : <Music2 />}</span>}
                <span className="recap-finale-stat"><small>{label}</small><strong>{title}</strong></span>
                <ChevronRight data-recap-action size={17} aria-hidden="true" />
              </button></li>
                )}</ul> : <p>Your highlights will appear here as you listen.</p>}
          </div>}

        </div>
        {page === 5 && highlights.some((highlight) => highlight.image) && <div className="recap-finale-art" aria-hidden="true">
          {highlights.filter((highlight) => highlight.image).map(({ page: chapter, image }) => <Cover key={chapter} item={{ cover_art_url: image }} />)}
        </div>}
        {hasVisual && <div className={'annual-recap-visual' + (collage ? ' recap-collage' : '') + (page === 2 && playing ? ' is-playing' : '')} aria-hidden="true">
          {collage && rankedAlbums.slice(1).map((record, index) => <Cover key={record.key} item={record} className={'recap-fan recap-fan-' + index} />)}
          {page === 2 && <div className="annual-recap-vinyl" />}
          <motion.div key={page === 4 ? selectedMonth.index : item.key || item.id || item.title} className="recap-main-art"
            initial={{ opacity: 0, scale: reduced ? 1 : .94 }} animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: reduced ? 0 : .26, ease: 'easeOut' }}>
            <Cover item={item} />
          </motion.div>
          {page === 4 && <div className="recap-month-feature"><span>{selectedMonth.month} {year}</span><strong>{selectedMonth.title}</strong></div>}
        </div>}
      </motion.div>
    </AnimatePresence>

    </section>
      <nav className="annual-recap-chapters" aria-label="Recap chapters">
        {labels.map((label, index) => <button key={label} type="button" aria-label={label} aria-current={page === index ? 'step' : undefined} data-seen={index < page} title={label} onClick={() => go(index)} />)}
      </nav>
  </main>;
}