import {Disc3} from 'lucide-react';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import ArtworkFlow from '@/components/ArtworkFlow';

export default function MomentFormatArt({post,active,draft=false}){
 const cover=useCoverUrl(post.track?.cover_art_url);
 const lyrics=post.moment_style==='lyrics';
 const excerpt=String(post.lyric_excerpt||'').trim();
 return <div className="moment-format-art" data-format={lyrics?'lyrics':'artwork'}>
  {cover&&<div className="moment-format-blur" style={{backgroundImage:'url('+JSON.stringify(cover)+')'}} aria-hidden="true"/>}
  {cover&&<ArtworkFlow url={cover} active={active}/>}
  <div className="moment-format-shade" aria-hidden="true"/>
  {lyrics?<div className="moment-format-lyrics" data-compact={excerpt.length>105}>{excerpt&&String(post.lyric_excerpt).trim().split(/\r?\n/).map((line,i)=><p key={i}>{line}</p>)}{!excerpt&&<p>{draft?(post.track?'Your words go here.':'Choose a song.'):'Song unavailable.'}</p>}</div>:cover?<img src={cover} alt="" className="moment-format-cover" draggable={false}/>:<Disc3 className="moment-format-disc" aria-hidden="true"/>}
 </div>;
}
