import {Disc3} from 'lucide-react';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import MotionGradient from '@/components/MotionGradient';
import ArtworkFlow from '@/components/ArtworkFlow';

export default function MomentFormatArt({post,active,draft=false,animate=true,emoji=""}){
 const cover=useCoverUrl(post.track?.cover_art_url);
 const textNote=post.moment_style==='text-note';
 const lyrics=post.moment_style==='lyrics';
 const excerpt=String((textNote?post.caption:post.lyric_excerpt)||'').trim();
 return <div className="moment-format-art" data-format={textNote?'text-note':lyrics?'lyrics':'artwork'}>
  {cover&&<div className="moment-format-blur" style={{backgroundImage:'url('+JSON.stringify(cover)+')'}} aria-hidden="true"/>}
  {cover&&animate&&<ArtworkFlow url={cover} active={active} reel={!draft}/>}
  {!cover&&textNote&&<MotionGradient colors={["#151622","#4e466f","#243b55","#71534c"]} speed={1.1} active={active} pauseWhenCovered className="reel-art-flow"/>}
  <div className="moment-format-shade" aria-hidden="true"/>
  {textNote?<div className="moment-format-lyrics moment-format-note" data-compact={excerpt.length>58}>{emoji&&<span className="moment-format-note-emoji">{emoji}</span>}<p>{excerpt}</p></div>:lyrics?<div className="moment-format-lyrics" data-compact={excerpt.length>105}>{excerpt&&String(post.lyric_excerpt).trim().split(/\r?\n/).map((line,i)=><p key={i}>{line}</p>)}{!excerpt&&<p>{draft?(post.track?'Your words go here.':'Choose a song.'):'Song unavailable.'}</p>}</div>:cover?<img src={cover} alt="" className="moment-format-cover" draggable={false}/>:<Disc3 className="moment-format-disc" aria-hidden="true"/>}
 </div>;
}
