import {useLongPressMenu} from '@/hooks/useLongPressMenu';
import TrackOptionsMenu from '@/components/track/TrackOptionsMenu';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Pause, ChevronLeft, ChevronRight, Music } from 'lucide-react';
import { Image } from '@/components/ui/image';
import { useCoverUrl } from '@/hooks/useCoverUrl';
import './home-spotlight.css';

function DiscoveryCover({ track, offset, selected, playing, onChoose, repositioning }) {
  const cover = useCoverUrl(track.cover_art_url);
  const lp=useLongPressMenu(false,{allowButtons:true});
  const distance = Math.abs(offset);
  const style = { zIndex: 10 - distance, '--offset': offset, '--distance': distance, '--cover-scale': 1 - distance * .07 };
  return <li ref={lp.ref} {...lp.handlers} className={'song-menu-surface home-discovery-cover' + (selected ? ' is-selected' : '') + (repositioning ? ' is-repositioning' : '')} style={style}>
  <button type="button" className="home-discovery-art" onClick={e=>{if(lp.consumeLongPress()){e.preventDefault();return;}onChoose();}} aria-label={(selected && playing ? 'Pause ' : 'Play ') + track.title + ' by ' + (track.artist || 'Unknown artist')} aria-current={selected ? 'true' : undefined} tabIndex={selected?0:-1}>
   {cover ? <Image src={cover} alt="" fittingType="fill" className="w-full h-full" /> : <Music size={48} />}
   <span className="home-discovery-play" aria-hidden="true">{selected && playing ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}</span>
  </button>
  <TrackOptionsMenu track={track} anchorRef={lp.ref} openSignal={lp.signal} className="song-menu-reveal song-cover-options" triggerTabIndex={selected?0:-1}/>
  <div className="home-discovery-label"><Link to={'/track/' + track.id} tabIndex={selected ? 0 : -1} onClick={e=>{if(lp.consumeLongPress())e.preventDefault();}}>{track.title}</Link><p>{track.artist || track.uploader_name || 'PUBLIC artist'}</p></div>
 </li>;
}

export function HomeSpotlightSkeleton(){
 return <section className="home-discovery home-discovery-flow home-discovery-skeleton" aria-busy="true" aria-label="Loading music recommendations">
  <div className="home-discovery-intro"><h2><span>Find your next</span>{' '}<em>favorite.</em></h2></div>
  <div className="home-discovery-stage" aria-hidden="true"><ol className="home-discovery-covers">
   {[-2,-1,0,1,2].map(offset=><li key={offset} className={'home-discovery-cover'+(offset===0?' is-selected':'')} style={{'--offset':offset,'--distance':Math.abs(offset),'--cover-scale':1-Math.abs(offset)*.07,zIndex:10-Math.abs(offset)}}><div className="home-discovery-art"/><div className="home-discovery-label"><i/><i/></div></li>)}
   </ol></div>
  <footer className="home-discovery-controls" aria-hidden="true"><div className="home-discovery-arrows"><i/><i/><i/></div></footer>
  <span className="sr-only" role="status">Finding music recommendations…</span>
 </section>;
}
export default function HomeSpotlight({ track = undefined, tracks = [], currentTrackId = undefined, isPlaying = false, onSelect = undefined, renderCover = undefined, carouselLabel = undefined, autoRotate = false }) {
  const unique = new Map();for (const item of tracks.length ? tracks : track ? [track] : []) if (item?.id && !unique.has(item.id)) unique.set(item.id, item);
  const queue = [...unique.values()].slice(0, 24),[selectedId, setSelectedId] = useState(null);
  const carouselRef=useRef(null);
  const [paused,setPaused]=useState(false);
  const rotating=autoRotate&&!isPlaying&&!paused;
  useEffect(()=>{
    const stage=stageRef.current;
    const section=carouselRef.current;
    if(!rotating||queue.length<2||!section||!stage)return;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    const hover=window.matchMedia('(hover: hover)');
    let visible=false;
    const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
    },{threshold:.25});
    if(observer)observer.observe(stage);
    else visible=true;
    const timer=window.setInterval(()=>{
      if(!visible||document.hidden||reduced.matches||gesture.current||wheelState.current.timer||(hover.matches&&section.matches(':hover'))||section.querySelector(':focus-visible'))return;
      wheelMove.current?.(1);
    },6000);
    return()=>{observer?.disconnect();window.clearInterval(timer);};
  },[rotating,queue.length,selectedId]);
  const gesture = useRef(null),suppressClickUntil = useRef(0),touchHandlers = useRef(null);
  const stageRef = useRef(null),wheelMove = useRef(null),wheelState = useRef({ total: 0, last: 0, direction: 0, timer: null, step: 215 });
  const dragFrame = useRef(null),dragValue = useRef(0),dragSpacing = useRef(215);
  function coverStep() {const stage = stageRef.current,value = stage && typeof getComputedStyle === 'function' ? parseFloat(getComputedStyle(stage).getPropertyValue('--cover-step')) : 0;return value > 0 ? value : 215;}
  function paintDrag(distance, spacing = 0) {
    if (spacing > 0) dragSpacing.current = spacing;
    dragValue.current = distance;
    const apply = () => {dragFrame.current = null;const stage = stageRef.current,value = dragValue.current;stage?.classList?.toggle('is-dragging', value !== 0);stage?.style?.setProperty('--drag-px', value + 'px');stage?.style?.setProperty('--drag-fraction', String(value / dragSpacing.current));};
    if (!distance || typeof requestAnimationFrame !== 'function') {if (dragFrame.current !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(dragFrame.current);dragFrame.current = null;apply();} else
    if (dragFrame.current === null) dragFrame.current = requestAnimationFrame(apply);
  }
  useEffect(() => {
    const stage = stageRef.current;if (!stage || queue.length < 2) return;
    const onWheel = (event) => {
      if (event.ctrlKey || gesture.current) return;
      const shifted = event.shiftKey && Math.abs(event.deltaX) < 1,dx = shifted ? event.deltaY : event.deltaX;
      if (!dx || !shifted && Math.abs(dx) <= Math.abs(event.deltaY) * 1.15) return;
      if (event.cancelable) event.preventDefault();
      const now = Date.now(),direction = Math.sign(dx),wheel = wheelState.current;
      if (now - wheel.last > 160 || direction !== wheel.direction) {wheel.total = 0;wheel.step = coverStep();}
      wheel.last = now;wheel.direction = direction;
      const step = wheel.step || 215;wheel.total += Math.max(-step * 3, Math.min(step * 3, dx * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientWidth || 300 : 1)));
      // Consume complete cover widths immediately; keep the residual under the fingers.
      const crossings = Math.trunc(wheel.total / step);
      if (crossings) {wheelMove.current?.(crossings);wheel.total -= crossings * step;}
      paintDrag(-wheel.total, step);
      clearTimeout(wheel.timer);wheel.timer = setTimeout(() => {const remaining = wheel.total;wheel.total = 0;wheel.timer = null;paintDrag(0);if (Math.abs(remaining) >= Math.max(24, step * .18)) wheelMove.current?.(Math.sign(remaining));}, 80);
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => {stage.removeEventListener('wheel', onWheel);clearTimeout(wheelState.current.timer);wheelState.current.timer=null;wheelState.current.total = 0;paintDrag(0);};
  }, [queue.length]);
  // Native, non-passive touch movement keeps Safari from taking over horizontal
  // swipes. Touch and mouse/pen use the same gesture logic without double firing.
  useEffect(() => {
    const stage = stageRef.current;if (!stage || queue.length < 2) return;
    const pointer = (touch, event) => ({ pointerId: touch.identifier, pointerType: 'touch', button: 0, isPrimary: true, clientX: touch.clientX, clientY: touch.clientY, currentTarget: stage, cancelable: event.cancelable, preventDefault: () => event.preventDefault() });
    const cancel = () => {const start = gesture.current;if (start) touchHandlers.current?.end({pointerId: start.id, clientX: start.x, clientY: start.y}, true);};
    const onStart = (event) => {if(event.target?.closest?.('[data-song-menu-trigger],[data-public-menu]'))return;if (event.touches.length !== 1) {cancel();return;}touchHandlers.current?.start(pointer(event.touches[0], event));};
    const onMove = (event) => {
      if (event.touches.length !== 1) {cancel();return;}
      const touch = Array.from(event.touches).find((item) => item.identifier === gesture.current?.id);
      if (touch) touchHandlers.current?.move(pointer(touch, event));
    };
    const onEnd = (event) => {
      const touch = Array.from(event.changedTouches).find((item) => item.identifier === gesture.current?.id);
      if (!touch) return;
      // Cancel the compatibility click only for a horizontal drag, never a tap.
      if (gesture.current?.axis === 'horizontal' && event.cancelable) event.preventDefault();
      touchHandlers.current?.end(pointer(touch, event));
    };
    stage.addEventListener('touchstart', onStart, {passive: true});
    stage.addEventListener('touchmove', onMove, {passive: false});
    stage.addEventListener('touchend', onEnd, {passive: false});
    stage.addEventListener('touchcancel', cancel, {passive: true});
    return () => {
      stage.removeEventListener('touchstart', onStart);stage.removeEventListener('touchmove', onMove);
      stage.removeEventListener('touchend', onEnd);stage.removeEventListener('touchcancel', cancel);cancel();
    };
  }, [queue.length]);
  const lastOffsets=useRef(new Map());
  const offsets=new Map();
  const selectedIndex=Math.max(0,queue.findIndex(item=>item.id===selectedId));
  queue.forEach((item,index)=>{
    const forward=(index-selectedIndex+queue.length)%queue.length;
    offsets.set(item.id,forward>queue.length/2?forward-queue.length:forward);
  });
  useLayoutEffect(()=>{lastOffsets.current=offsets;});
  if (!queue.length) return null;
  const found = queue.findIndex((item) => item.id === selectedId),active = found >= 0 ? found : 0,selected = queue[active];
  const move = (direction) => setSelectedId((previous) => {const index = queue.findIndex((item) => item.id === previous),start = index >= 0 ? index : 0;return queue[((start + direction) % queue.length + queue.length) % queue.length].id;});
  wheelMove.current = move;
  const finishGesture = (event, cancelled = false) => {
    const start = gesture.current;if (!start || start.id !== event.pointerId) return;gesture.current = null;
    const dx = event.clientX - start.x,dy = event.clientY - start.y,horizontal = start.axis === 'horizontal' || !start.axis && Math.abs(dx) > Math.abs(dy) * 1.25;
    paintDrag(0);
    if (start.axis === 'horizontal' || horizontal && Math.abs(dx) > 10) suppressClickUntil.current = Date.now() + 500;
    if (cancelled || queue.length < 2 || !horizontal) return;
    const step = start.step,velocity = (event.clientX - start.sampleX) / Math.max(8, Date.now() - start.sampleTime),distance = Math.abs(dx);
    const flick = Math.abs(velocity) > .45 && distance > 18;
    if (distance >= Math.max(30, step * .22) || flick) {const count = Math.min(3, Math.max(1, Math.round(distance / step)));move((dx < 0 ? 1 : -1) * count);}
  };
  const beginGesture = (event) => {if(event.target?.closest?.('[data-song-menu-trigger],[data-public-menu]'))return;if (event.isPrimary === false || event.button !== 0 || gesture.current) return;clearTimeout(wheelState.current.timer);wheelState.current.timer=null;wheelState.current.total=0;wheelState.current.last=0;paintDrag(0);suppressClickUntil.current = 0;gesture.current = { captured:false,id: event.pointerId, x: event.clientX, y: event.clientY, axis: '', sampleX: event.clientX, sampleTime: Date.now(), step: coverStep() };};
  const updateGesture = (event) => {const start = gesture.current;if (!start || start.id !== event.pointerId) return;const dx = Math.abs(event.clientX - start.x),dy = Math.abs(event.clientY - start.y);if (!start.axis && Math.max(dx, dy) > 10) {if (dx > dy * 1.25) {start.axis = 'horizontal';if (event.pointerType !== 'touch') {try{event.currentTarget.setPointerCapture?.(event.pointerId);start.captured=!!event.currentTarget.setPointerCapture;}catch{/* A failed capture can still drag within this surface. */}}} else if (dy > dx * 1.25) start.axis = 'vertical';}if (start.axis === 'horizontal') {if (event.cancelable) event.preventDefault();const step = start.step;paintDrag(Math.max(-step * 2.5, Math.min(step * 2.5, event.clientX - start.x)), step);if (Date.now() - start.sampleTime > 80) {start.sampleX = event.clientX;start.sampleTime = Date.now();}}};
  touchHandlers.current = { start: beginGesture, move: updateGesture, end: finishGesture };
  const visible = queue.map((item,index)=>{
    const offset=offsets.get(item.id);
    const before=lastOffsets.current.get(item.id);
    const repositioning=autoRotate&&queue.length>2&&before!=null&&Math.abs(offset-before)>1&&offset*before<0;
    return {item,index,offset,repositioning};
  }).filter(item=>Math.abs(item.offset)<=(autoRotate?4:3));
  return <section ref={carouselRef} className={autoRotate?"home-discovery home-discovery-flow":"home-discovery"} aria-labelledby={carouselLabel ? undefined : "home-discovery-title"} aria-label={carouselLabel}>
  {!carouselLabel && <div className="home-discovery-intro"><h2 id="home-discovery-title"><span>Find your next</span>{' '}<em>favorite.</em></h2></div>}
  <div ref={stageRef} className={'home-discovery-stage' + (queue.length < 3 ? ' is-small' : '')} data-horizontal-scroll="true" role="region" aria-label={carouselLabel || "Discover music carousel"} tabIndex={0}
    onPointerDown={(event) => {if (event.pointerType !== 'touch') beginGesture(event);}}
    onPointerMove={(event) => {if (event.pointerType !== 'touch') updateGesture(event);}}
    onPointerUp={(event) => {if (event.pointerType !== 'touch') finishGesture(event);}} onPointerCancel={(event) => {if (event.pointerType !== 'touch') finishGesture(event, true);}} onPointerLeave={event=>{if(event.pointerType!=='touch'&&gesture.current&&!gesture.current.captured)finishGesture(event,true);}} onLostPointerCapture={(event) => {if (event.pointerType !== 'touch' && event.target === event.currentTarget && gesture.current?.id === event.pointerId) {if(gesture.current.axis==='horizontal')suppressClickUntil.current=Date.now()+500;gesture.current = null;paintDrag(0);}}}
    onClickCapture={(event) => {if (event.detail !== 0 && Date.now() < suppressClickUntil.current) {event.preventDefault();event.stopPropagation();}}}
    onDragStart={(event) => event.preventDefault()} onKeyDown={(event) => {if(event.target?.closest?.('[data-song-menu-trigger],[data-public-menu]'))return;if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {event.preventDefault();move(event.key === 'ArrowLeft' ? -1 : 1);}}}>
   <ol className="home-discovery-covers">{visible.map(({ item, index, offset, repositioning }) => {
    if (!renderCover) return <DiscoveryCover key={item.id} track={item} offset={offset} repositioning={repositioning} selected={index === active} playing={currentTrackId === item.id && isPlaying} onChoose={() => {setSelectedId(item.id);onSelect(queue, index);}} />;
    const distance = Math.abs(offset);
    return <li key={item.id} className={"home-discovery-cover" + (index === active ? " is-selected" : "")} style={/** @type {import("react").CSSProperties & Record<`--${string}`, number>} */ ({ zIndex: 10 - distance, "--offset": offset, "--distance": distance, "--cover-scale": 1 - distance * .07 })}>
     {renderCover(item, () => setSelectedId(item.id), index===active)}
    </li>;
   })}</ol>
  </div>
  <footer className="home-discovery-controls"><div className="home-discovery-progress hidden" role="progressbar" aria-label="Discovery position" aria-valuemin={1} aria-valuemax={queue.length} aria-valuenow={active + 1}><span style={{ width: (active + 1) / queue.length * 100 + '%' }} /></div><div className="home-discovery-arrows"><button data-navigation-circle="" type="button" aria-label={carouselLabel ? "Previous song" : "Previous discovery"} disabled={queue.length < 2} onClick={() => move(-1)}><ChevronLeft size={19} /></button>
  {autoRotate && queue.length>1 && !isPlaying && <button type="button" className="pm-rotate-control" aria-label={paused?"Resume carousel":"Pause carousel"} onClick={()=>setPaused(value=>!value)}>
   {paused?<Play size={14} />:<Pause size={14}/>}
  </button>}<button data-navigation-circle="" type="button" aria-label={carouselLabel ? "Next song" : "Next discovery"} disabled={queue.length < 2} onClick={() => move(1)}><ChevronRight size={19} /></button></div><p className="sr-only" aria-live={rotating?"off":"polite"}>{selected.title} by {selected.artist || selected.uploader_name || 'PUBLIC artist'}</p></footer>
 </section>;
}