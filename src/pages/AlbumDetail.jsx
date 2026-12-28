import AutoRecover from "@/components/AutoRecover";
import ArtworkViewer from "@/components/ArtworkViewer";
import {useEffect,useState} from 'react';
import {Link,useNavigate,useParams} from 'react-router-dom';
import {Play,Pause,Shuffle,Disc3,Loader2,ChevronLeft,Share2,ListMusic,MoreHorizontal} from 'lucide-react';
import {usePlayer} from '@/context/PlayerContext';
import {useAuth} from '@/lib/AuthContext';
import {useSafety} from '@/context/SafetyContext';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import {getPublishedTracks} from '@/lib/catalogCache';
import {linkedAlbumRecords} from '@/lib/albumData';
import {groupAlbums} from '@/lib/albumModel';
import {shareLink} from '@/lib/shareLink';
import {reportActionError} from '@/lib/actionError';
import {useToast} from '@/components/ui/use-toast';
import ArtistLinks from '@/components/ArtistLinks';
import TrackRow from '@/components/TrackRow';
import AlbumLibraryButton from '@/components/AlbumLibraryButton';
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem} from '@/components/ui/dropdown-menu';
import './track-editorial.css';
import './album-page.css';

// An album opens on the same release page as a song: full-bleed artwork hero,
// the title block over the shade, then the tracklist beside the album facts.
export default function AlbumDetail(){
 const {key}=useParams(),{user}=useAuth(),{blocked}=useSafety(),p=usePlayer(),nav=useNavigate(),{toast}=useToast();
 const [data,setData]=useState({key:null,album:null,error:false,loading:true}),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 useEffect(()=>{
  let alive=true;setData({key:null,album:null,error:false,loading:true});
  (async()=>{try{const tracks=await getPublishedTracks(revision>0),records=await linkedAlbumRecords(tracks);const album=groupAlbums(tracks.filter(t=>!blocked.has(t.uploader_id)),records).find(a=>a.key===key);if(alive)setData({key,album,error:false,loading:false});}catch{if(alive)setData({key,album:null,error:true,loading:false});}})();
  return()=>{alive=false;};
 },[key,revision,user?.id,blocked]);
 useEffect(()=>{const refresh=()=>setRevision(n=>n+1);window.addEventListener('catalog:invalidate',refresh);return()=>window.removeEventListener('catalog:invalidate',refresh);},[]);
 const album=data.key===key?data.album:null,cover=useCoverUrl(album?.cover_art_url);
 useEffect(()=>setFailed(false),[cover]);
 if(data.loading||data.key!==key)return <div className="py-20 grid place-items-center" role="status" aria-label="Loading album"><Loader2 className="animate-spin"/></div>;
 if(data.error)return <div className="py-20 text-center"><p>This album could not load.</p><AutoRecover scope="AlbumDetail.jsx2659" run={()=>setRevision(n=>n+1)}/></div>;
 if(!album)return <div className="py-20 text-center"><h1 className="text-2xl font-bold">Album unavailable</h1><p className="text-sm text-muted-foreground mt-3">There are no playable songs on this album right now.</p><Link to="/search" className="pm-recovery mt-4">Find music</Link></div>;
 const albumQueue=album.tracks.map(t=>({...t,album_id:'metadata:'+album.key}));
 const sameQueue=p.queue?.length===album.tracks.length&&album.tracks.every((t,i)=>p.queue[i]?.id===t.id),playing=sameQueue&&p.isPlaying;
 const genre=album.tracks.find(t=>t.genre)?.genre||null,minutes=album.duration>0?Math.max(1,Math.round(album.duration/60)):0;
 const runtime=minutes>=60?Math.floor(minutes/60)+" hr"+(minutes%60?" "+minutes%60+" min":""):minutes+" min";
 const facts=[['Artist',album.artist],['Released',album.year?String(album.year):''],['Genre',genre],['Songs',String(album.tracks.length)],['Runtime',minutes?runtime:'']].filter(([,value])=>value);
 async function play(shuffle=false){
  if(busy)return;setBusy(true);
  try{if(!shuffle&&sameQueue){p.togglePlay();return;}const queue=[...albumQueue];if(shuffle)for(let i=queue.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[queue[i],queue[j]]=[queue[j],queue[i]];}p.setShuffle(false);await p.playTrackAt(queue,0);}catch(e){reportActionError(e,'This album could not start. Please retry.');}finally{setBusy(false);}
 }
 return (
  <div className="track-page track-editorial track-redesigned track-artist-layout release-page album-page mx-auto">
   <div className="track-detail-content">
    <section className={"release-header release-header-full"+(cover&&!failed?" has-release-art":"")}>
     <div className="release-toolbar">
      <button data-navigation-circle="" className="release-round" aria-label="Back" onClick={()=>window.history.state?.idx>0?nav(-1):nav('/artist?name='+encodeURIComponent(album.artist))}><ChevronLeft size={26}/></button>
      <div className="release-toolbar-actions">
        <ArtworkViewer title={album.title} artist={album.artist} cover={failed ? null : cover} tracks={album.tracks} />
       <button className="release-round" aria-label="Share album" onClick={async()=>{try{if(await shareLink({title:album.title+' on PUBLIC',url:window.location.href,publicShare:{kind:'album',ref:album.tracks[0]?.id,key:album.key}})==='copied')toast({title:'Album link copied'});}catch(e){reportActionError(e,'Album link could not be shared.');}}}><Share2 size={21}/></button>
       <DropdownMenu>
        <DropdownMenuTrigger asChild><button className="release-round" aria-label="Album options"><MoreHorizontal size={22}/></button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
         <DropdownMenuItem onSelect={()=>{p.addManyToQueue(albumQueue);toast({title:"Album added to queue"});}}><ListMusic size={17} className="mr-2"/>Add to queue</DropdownMenuItem>
         <DropdownMenuItem disabled={busy} onSelect={()=>play(true)}><Shuffle size={17} className="mr-2"/>Shuffle album</DropdownMenuItem>
        </DropdownMenuContent>
       </DropdownMenu>
      </div>
     </div>
     <div className="release-art">{cover&&!failed?<img src={cover} alt={album.title+' cover'} loading="eager" fetchPriority="high" decoding="async" onError={()=>setFailed(true)}/>:<Disc3 size={52}/>}</div>
     <div className="track-hero-shade" aria-hidden="true"/>
     <div className="track-release-info">
      <h1>{album.title}</h1>
      <div className="release-artist"><ArtistLinks artist={album.artist} maxShown={8} linkClassName="hover:underline"/></div>
      <p className="release-subtitle">{[genre,album.year||null].filter(Boolean).join(' · ')}</p>
      <div className="release-play-controls">
       <button type="button" className="release-play-button" disabled={busy} aria-label={(playing?'Pause ':'Play ')+album.title} onClick={()=>play()}>{playing?<Pause size={22} fill="currentColor"/>:<Play size={22} fill="currentColor"/>}{playing?'Pause':'Play'}</button>
       <button type="button" className="release-add-button release-shuffle-button" aria-label="Shuffle album" disabled={busy} onClick={()=>play(true)}><Shuffle size={20}/><span>Shuffle</span></button>
       <AlbumLibraryButton key={album.key} tracks={album.tracks}/>
      </div>
     </div>
    </section>
    <div className="track-detail-columns">
     <section className="track-page-section album-tracklist" aria-label="Album songs">
      <h2 className="track-details-title">Tracklist <span className="pm-runtime">{album.tracks.length} {album.tracks.length===1?'song':'songs'}{minutes?' · '+runtime:''}</span></h2>
      <div className="album-song-list">{album.tracks.map((track,i)=><TrackRow key={track.id} track={track} index={i} showArt={false} compactRelease queue={albumQueue} queueIndex={i}/>)}</div>

     </section>
     <section className="release-credits album-credits" aria-label="About this album">
      <h2 className="track-details-title">About this album</h2>
      <dl className="catalog-song-facts">{facts.map(([label,value])=><div key={label} data-wide={String(value).length>70}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
     </section>
    </div>
   </div>
  </div>
 );
}