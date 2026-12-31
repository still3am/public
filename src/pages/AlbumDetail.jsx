import {ReleaseLoading} from "@/components/ContentSkeleton";
import AutoRecover from "@/components/AutoRecover";
import ArtworkViewer from "@/components/ArtworkViewer";
import {useEffect,useMemo,useRef,useState} from 'react';
import {Link,useNavigate,useParams} from 'react-router-dom';
import {Play,Pause,Shuffle,Disc3,ChevronLeft,Share2,ListMusic,MoreHorizontal} from 'lucide-react';
import {usePlayer} from '@/context/PlayerContext';
import {useAuth} from '@/lib/AuthContext';
import {useSafety} from '@/context/SafetyContext';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import {getPublishedTracks} from '@/lib/catalogCache';
import {linkedAlbumRecords,albumRecordsByTitle} from '@/lib/albumData';
import {albumPosition,hasVerifiedAlbumOrder} from '@/lib/albumModel';
import {resolveCatalogAlbum,playableReleaseTrack} from '@/lib/albumDetailModel';
import {isAlbumQueueActive} from '@/lib/albumPlayback';
import {summarizeAlbumFacts} from '@/lib/albumFacts';
import {shareLink} from '@/lib/shareLink';
import {reportActionError} from '@/lib/actionError';
import {useToast} from '@/components/ui/use-toast';
import ArtistLinks from '@/components/ArtistLinks';
import TrackRow from '@/components/TrackRow';
import AlbumLibraryButton from '@/components/AlbumLibraryButton';
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem} from '@/components/ui/dropdown-menu';
import './track-editorial.css';
import './album-page.css';
import './release-polish.css';

// An album opens on the same release page as a song: full-bleed artwork hero,
// the title block over the shade, then the tracklist beside the album facts.
export default function AlbumDetail(){
 const {key}=useParams(),{user}=useAuth(),{blocked}=useSafety(),p=usePlayer(),nav=useNavigate(),{toast}=useToast();
 const scope=JSON.stringify([key,user?.id??null,[...blocked].sort()]);
 const [data,setData]=useState({scope:null,key:null,album:null,error:false,loading:true}),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 useEffect(()=>{
  let alive=true;setData({scope,key:null,album:null,error:false,loading:true});
  (async()=>{try{const tracks=await getPublishedTracks(revision>0),visible=tracks.filter(t=>!blocked.has(t.uploader_id));const album=await resolveCatalogAlbum(visible,key,{linkedRecords:linkedAlbumRecords,recordsByTitle:albumRecordsByTitle});if(alive)setData({scope,key,album,error:false,loading:false});}catch{if(alive)setData({scope,key,album:null,error:true,loading:false});}})();
  return()=>{alive=false;};
 },[scope,key,revision,blocked]);
 useEffect(()=>{const refresh=()=>setRevision(n=>n+1);window.addEventListener('catalog:invalidate',refresh);return()=>window.removeEventListener('catalog:invalidate',refresh);},[]);
 const playbackLock=useRef(false);
 const album=data.scope===scope&&data.key===key?data.album:null,cover=useCoverUrl(album?.cover_art_url);
 useEffect(()=>setFailed(false),[cover]);
 const albumQueue=useMemo(()=>album?album.tracks.filter(playableReleaseTrack).map(t=>({...t,album_id:'metadata:'+album.key})):[],[album]);
 const queueIndexes=useMemo(()=>new Map(albumQueue.map((t,i)=>[t.id,i])),[albumQueue]);
 const summary=useMemo(()=>summarizeAlbumFacts(album?.tracks??[]),[album]);
 if(data.loading||data.scope!==scope||data.key!==key)return <ReleaseLoading label="Loading album…"/>;
 if(data.error)return <div className="py-20 text-center"><p>This album could not load.</p><AutoRecover scope="AlbumDetail.jsx2659" run={()=>setRevision(n=>n+1)}/></div>;
 if(!album)return <div className="py-20 text-center"><h1 className="text-2xl font-bold">Album unavailable</h1><p className="text-sm text-muted-foreground mt-3">There are no playable songs on this album right now.</p><Link to="/search" className="pm-recovery mt-4">Find music</Link></div>;
 const hasOrder=hasVerifiedAlbumOrder(album.tracks),multiDisc=album.tracks.some(t=>albumPosition(t.disc_number)>1);
 const sameQueue=isAlbumQueueActive(albumQueue,p.queue,p.currentTrack),playing=sameQueue&&p.isPlaying;
 const {genre,genres,year,runtime,fullDuration,durationIncomplete,count}=summary;
 const facts=[['Artist',album.artist],['Released',year?String(year):''],[genre?'Genre':'Catalog genres',genres.join(', ')],['Available songs',String(count)],[fullDuration?'Runtime':'Known runtime',runtime]].filter(([,value])=>value);

 async function play(shuffle=false){
  if(playbackLock.current||!albumQueue.length||(shuffle&&albumQueue.length<2))return;playbackLock.current=true;setBusy(true);
  try{if(!shuffle&&sameQueue){await p.togglePlay();return;}const queue=[...albumQueue];if(shuffle)for(let i=queue.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[queue[i],queue[j]]=[queue[j],queue[i]];}p.setShuffle(false);await p.playTrackAt(queue,0);}catch(e){reportActionError(e,'This album could not start. Please retry.');}finally{playbackLock.current=false;setBusy(false);}
 }
 return (
  <div className="track-page track-editorial track-redesigned track-artist-layout release-page album-page mx-auto">
   <div className="track-detail-content">
    <section className={"release-header release-header-full"+(cover&&!failed?" has-release-art":"")}>
     <div className="release-toolbar">
      <button data-navigation-circle="" className="release-round" aria-label="Back" onClick={()=>window.history.state?.idx>0?nav(-1):nav('/artist?name='+encodeURIComponent(album.artist))}><ChevronLeft size={26}/></button>
      <div className="release-toolbar-actions">
        <ArtworkViewer title={album.title} artist={album.artist} cover={failed ? null : cover} tracks={album.tracks} />
       <button className="release-round" aria-label="Share album" onClick={async()=>{try{if(await shareLink({title:album.title+' on PUBLIC',url:window.location.href})==='copied')toast({title:'Album link copied'});}catch(e){reportActionError(e,'Album link could not be shared.');}}}><Share2 size={21}/></button>
       <DropdownMenu>
        <DropdownMenuTrigger asChild><button className="release-round" aria-label="Album options"><MoreHorizontal size={22}/></button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
         <DropdownMenuItem disabled={!albumQueue.length} onSelect={()=>{p.addManyToQueue(albumQueue);toast({title:"Album added to queue"});}}><ListMusic size={17} className="mr-2"/>Add to queue</DropdownMenuItem>
         <DropdownMenuItem disabled={busy||albumQueue.length<2} onSelect={()=>play(true)}><Shuffle size={17} className="mr-2"/>Shuffle album</DropdownMenuItem>
        </DropdownMenuContent>
       </DropdownMenu>
      </div>
     </div>
     <div className="release-art">{cover&&!failed?<img src={cover} alt={album.title+' cover'} loading="eager" fetchPriority="high" decoding="async" onError={()=>setFailed(true)}/>:<Disc3 size={52}/>}</div>
     <div className="track-hero-shade" aria-hidden="true"/>
     <div className="track-release-info">
      <h1>{album.title}</h1>
      <div className="release-artist"><ArtistLinks artist={album.artist} maxShown={8} linkClassName="hover:underline"/></div>
      <p className="release-subtitle">{[genre,year].filter(Boolean).join(' · ')}</p>
      <div className="release-play-controls">
       <button type="button" className="release-play-button" disabled={busy||!albumQueue.length} aria-label={(playing?'Pause ':'Play ')+album.title} onClick={()=>play()}>{playing?<Pause size={22} fill="currentColor"/>:<Play size={22} fill="currentColor"/>}{playing?'Pause':'Play'}</button>
       <button type="button" className="release-add-button release-shuffle-button" aria-label="Shuffle album" disabled={busy||albumQueue.length<2} onClick={()=>play(true)}><Shuffle size={20}/><span>Shuffle</span></button>
       <AlbumLibraryButton key={scope} tracks={album.tracks}/>
      </div>
     </div>
    </section>
    <div className="track-detail-columns">
     <section className="track-page-section album-tracklist" aria-label="Album songs">
      <h2 className="track-details-title">{hasOrder?"Tracklist":"Available tracks"} <span className="pm-runtime">{count} {count===1?'song':'songs'}{fullDuration&&runtime?' · '+runtime:''}</span></h2>
      {!hasOrder&&<p className="album-song-count">Original track positions are unavailable for this catalog selection.</p>}
      <div className="album-song-list">{album.tracks.map((track)=>{const i=queueIndexes.get(track.id)??-1,position=hasOrder?(multiDisc?(albumPosition(track.disc_number)||1)+"."+albumPosition(track.track_number):String(albumPosition(track.track_number))):"";return <TrackRow key={track.id} track={track} positionLabel={position} showArt={false} compactRelease hideCatalogMeta playable={i>=0} queue={albumQueue} queueIndex={i}/>;})}</div>

     </section>
     <section className="release-credits album-credits" aria-label="About this album">
      <h2 className="track-details-title">About this album</h2>
      <dl className="catalog-song-facts">{facts.map(([label,value])=><div key={label} data-wide={String(value).length>70}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {durationIncomplete&&<p className="album-song-count">Duration is unavailable for some songs.</p>}
     </section>
    </div>
   </div>
  </div>
 );
}