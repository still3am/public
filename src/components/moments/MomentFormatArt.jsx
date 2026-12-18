import {Disc3} from 'lucide-react';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import MotionGradient from '@/components/MotionGradient';
import ArtworkFlow from '@/components/ArtworkFlow';
import MomentLyrics from './MomentLyrics';
import {MOMENT_SYNCED_LYRIC_MARK} from '@/lib/momentFormats';
import {momentClipTime} from '@/lib/momentClipTiming';

export default function MomentFormatArt({post,active,draft=false,animate=true,emoji="",readTime}){
 const cover=useCoverUrl(post.track?.cover_art_url);
 const card=post.moment_style==='card';
 const textNote=post.moment_style==='text-note';
 const lyrics=post.moment_style==='lyrics';
 const raw=String((textNote?post.caption:post.lyric_excerpt)||'').trim();
 // Legacy Moments store an excerpt. New lyric Moments store only the track and
 // clip timing, so the reel reads timed lyrics from the approved source.
 const synced=lyrics&&(!raw||raw===MOMENT_SYNCED_LYRIC_MARK);
 const excerpt=textNote||!synced?raw:'';
 const useFlow=animate&&post.flow_enabled!==false;
 const start=Number(post.clip_start)||0;
 const length=Number(post.clip_duration)||0;
 return <div className="moment-format-art" data-format={card?'card':textNote?'text-note':lyrics?'lyrics':'artwork'} data-lyric-style={lyrics?(post.lyric_style||'bold'):undefined}>
  {cover&&<div className="moment-format-blur" style={{backgroundImage:'url('+JSON.stringify(cover)+')'}} aria-hidden="true"/>}
  {cover&&useFlow&&<ArtworkFlow url={cover} active={active} reel/>}
  {!cover&&useFlow&&<MotionGradient colors={["#151622","#4e466f","#243b55","#71534c"]} speed={1.1} active={active} pauseWhenCovered className="reel-art-flow"/>}
  <div className="moment-format-shade" aria-hidden="true"/>
  {card?<div className="moment-format-card">
   <span className="moment-format-card-cover">{cover?<img src={cover} alt=""/>:<Disc3 size={22} aria-hidden="true"/>}</span>
   <span className="moment-format-card-copy"><strong>{post.track?.title||(draft?'Your song':'Song unavailable')}</strong><small>{post.track?.artist||'PUBLIC'}</small></span>
   {length>0&&<span className="moment-format-card-range">{momentClipTime(start)}–{momentClipTime(start+length)}</span>}
  </div>:textNote?<div className="moment-format-lyrics moment-format-note" data-compact={excerpt.length>58}>{emoji&&<span className="moment-format-note-emoji">{emoji}</span>}<p>{excerpt}</p></div>:lyrics?(synced?<MomentLyrics track={post.track} start={start} duration={length} active={active} readTime={readTime} draft={draft}/>:<div className="moment-format-lyrics" data-compact={excerpt.length>105}>{excerpt&&<>{post.lyric_style==='classic'&&<span aria-hidden="true" className="moment-lyric-quote">“</span>}{excerpt.split(/\r?\n/).map((line,i)=><p key={i}>{line}</p>)}</>}</div>):cover?<img src={cover} alt="" className="moment-format-cover" draggable={false}/>:<Disc3 className="moment-format-disc" aria-hidden="true"/>}
 </div>;
}