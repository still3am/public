import AutoRecover from "@/components/AutoRecover";
import './catalog-about.css';
import { useEffect, useState } from 'react';
import { findSongInfo } from '@/lib/songInfo';
import { formatTime } from '@/lib/audio-utils';
import {Link} from 'react-router-dom';
import ArtistLinks from '@/components/ArtistLinks';
import {albumReferenceForTrack,albumUrl} from '@/lib/albumModel';
import {knownAlbum,knownGenre,publicCatalogInfoAllowed,songReleaseDate,trackFactsIdentity} from '@/lib/trackFacts';

const display = value => Array.isArray(value) ? value.filter(Boolean).join(', ') : typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
/** @param {{track:any}} props */
export default function SongCatalogInfo({ track }) {
  const allowed=publicCatalogInfoAllowed(track),identity=trackFactsIdentity(track);
  const [state,setState]=useState({identity:null,info:null,loading:false,error:false}),[retry,setRetry]=useState(0);
  const current=allowed&&state.identity===identity?state:{info:null,loading:allowed,error:false};
  const {info,loading,error}=current;
  useEffect(() => {
    let alive=true;
    if(!allowed){setState({identity,info:null,loading:false,error:false});return;}
    setState({identity,info:null,loading:true,error:false});
    findSongInfo(track).then(value=>{if(alive)setState({identity,info:value,loading:false,error:false});})
      .catch(()=>{if(alive)setState({identity,info:null,loading:false,error:true});});
    return ()=>{alive=false;};
  },[identity,allowed,retry]);
  const savedAlbum=knownAlbum(track);
  const publicTrack=track.is_published===true&&track.approval_status==="approved";
  const reference=publicTrack?albumReferenceForTrack(track):null;
  const rows = [
    ['Artist', track.artist || info?.artists],
    ['Album', savedAlbum || info?.album],
    ['Released', songReleaseDate(track,info)],
    ['Duration', Number.isFinite(Number(track.duration_seconds))&&track.duration_seconds > 0 ? formatTime(track.duration_seconds) : ''],
    ['Genre', knownGenre(track.genre)],
    ['Produced by', info?.producer], ['Mixed by', info?.mixer],
    ['Engineering', info?.engineer], ['Composed by', info?.composer],
    ['Lyrics by', info?.lyricist], ['Written by', info?.writer],
    ['Arranged by', info?.arranger], ['Performed by', info?.performers]
  ].map(([label,value]) => [label,display(value)]).filter(([,value]) => value);
  return <div className="catalog-about track-song-info">
    {rows.length > 0 && <dl className="catalog-song-facts">{rows.map(([label,value]) => <div key={label} data-wide={value.length > 70}><dt>{label}</dt><dd>{label==="Album"&&reference&&savedAlbum?<Link className="catalog-detail-link" to={albumUrl(reference)}>{value}</Link>:label==="Artist"?<ArtistLinks artist={value} maxShown={8} linkClassName="catalog-detail-link"/>:label==="Genre"&&publicTrack?<Link className="catalog-detail-link" to={"/search?genre="+encodeURIComponent(value)}>{value}</Link>:value}</dd></div>)}</dl>}
    {loading && <p className="track-info-status" role="status">Loading additional credits…</p>}
    {error && <p className="track-info-status" role="status">Additional credits couldn’t load. <AutoRecover scope={"song-credits:"+track.id} run={() => setRetry(value => value + 1)}/></p>}
    {!loading && !error && !rows.length && <p className="track-info-status">Song details haven’t been added yet.</p>}
  </div>;
}
