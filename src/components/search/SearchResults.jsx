import "./search-results-layout.css";
import {useState} from "react";
import { Link } from "react-router-dom";
import { Users } from "lucide-react";
import TrackCard from "@/components/TrackCard";
import Avatar from "@/components/Avatar";
import ArtistRow from "@/components/search/ArtistRow";
import PlaylistCard from "@/components/playlist/PlaylistCard";

/** @param {any} props */
function SectionTitle({ children,count }) {
  return <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight mb-3">{children}<span className="pm-result-count">{count}</span></h2>;
}

/** @param {any} props */
export default function SearchResults({ tracks = [], lyricMatchIds = [], artists = [], people = [], playlists = [], dimmed }) {
  const [choice,setChoice]=useState("All");
  const lyricSet=new Set(lyricMatchIds);
  const groups={Songs:tracks,Artists:artists,People:people,Playlists:playlists,"My uploads":tracks.filter(t=>t._personal),"Lyrics":tracks.filter(t=>lyricSet.has(t.id))};
  const available=Object.keys(groups).filter(label=>groups[label].length>0);
  const active=available.includes(choice)?choice:"All";
  const songs=["My uploads","Lyrics"].includes(active)?groups[active]:tracks;
  return (
    <div aria-busy={!!dimmed} className={`search-results-workspace pm-search-layout transition-opacity ${dimmed ? "opacity-60" : "opacity-100"}`}>
      {available.length>1&&<div className="pm-results-switch" role="group" aria-label="Filter search results">
        {["All",...available].map(label=><button type="button" key={label} aria-pressed={active===label} onClick={()=>setChoice(label)}>{label}{label!=="All"&&<span>{groups[label].length}</span>}</button>)}
      </div>}
      {(active==="All"||active==="Artists") && artists.length > 0 &&
      <section className="search-result-section search-result-artists" aria-label="Artists">
          <SectionTitle count={artists.length}>Artists</SectionTitle>
          <div className="search-result-rows">
            {artists.map((a) =>
          <ArtistRow key={a.id} artist={a} />
          )}
          </div>
        </section>
      }

      {(active==="All"||active==="People") && people.length > 0 &&
      <section className="search-result-section search-result-people" aria-label="People">
          <SectionTitle count={people.length}>
            <Users size={14} /> People
          </SectionTitle>
          <div className="search-result-rows">
            {people.map((u) =>
          <Link
            key={u.id}
            to={`/profile/${u.id}`}
            className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-foreground/[0.03] transition">
            
                <Avatar user={u} size={48} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold truncate">
                    {u.display_name || u.full_name || "Unnamed"}
                  </div>
                  {(u.username || u.bio || u.location) &&
              <div className="text-xs text-foreground/50 truncate">
                      {u.username?"@"+u.username.replace(/^@/,""):u.bio || u.location}
                    </div>
              }
                </div>
              </Link>
          )}
          </div>
        </section>
      }

      {["All","Songs","My uploads","Lyrics"].includes(active) && songs.length > 0 &&
      <section className="search-result-section search-result-tracks" aria-label="Songs">
          <SectionTitle count={songs.length}>{active==="All"?"Songs":active}</SectionTitle>
          <div className="search-result-grid grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {songs.map((t) =>
          <div key={t.id} className="min-w-0">
            <TrackCard track={t} queue={songs} />
            {t._personal && <span className="pm-private-scope">Only you</span>}
            {lyricMatchIds.includes(t.id) && <p className="mt-1 text-xs text-muted-foreground">Matches lyrics</p>}
          </div>
          )}
          </div>
        </section>
      }

      {(active==="All"||active==="Playlists") && playlists.length > 0 &&
      <section className="search-result-section search-result-playlists" aria-label="Playlists">
          <SectionTitle count={playlists.length}>Playlists</SectionTitle>
          <div className="search-result-grid grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {playlists.map((pl) =>
          <PlaylistCard key={pl.id} playlist={pl} />
          )}
          </div>
        </section>
      }


    </div>);

}