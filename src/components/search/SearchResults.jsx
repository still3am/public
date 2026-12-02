import { Link } from "react-router-dom";
import { Users } from "lucide-react";
import TrackCard from "@/components/TrackCard";
import Avatar from "@/components/Avatar";
import ArtistRow from "@/components/search/ArtistRow";
import PlaylistCard from "@/components/playlist/PlaylistCard";

/** @param {any} props */
function SectionTitle({ children }) {
  return <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight mb-3">{children}</h2>;
}

/** @param {any} props */
export default function SearchResults({ tracks = [], lyricMatchIds = [], artists = [], people = [], playlists = [], dimmed }) {
  return (
    <div aria-busy={!!dimmed} className={`search-results-workspace space-y-8 transition-opacity ${dimmed ? "opacity-60" : "opacity-100"}`}>
      {artists.length > 0 &&
      <section className="search-result-section search-result-artists" aria-label="Artists">
          <SectionTitle count={artists.length}>Artists</SectionTitle>
          <div className="search-result-rows space-y-1">
            {artists.map((a) =>
          <ArtistRow key={a.id} artist={a} />
          )}
          </div>
        </section>
      }

      {tracks.length > 0 &&
      <section className="search-result-section search-result-tracks" aria-label="Songs">
          <SectionTitle count={tracks.length}>Songs</SectionTitle>
          <div className="search-result-grid grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {tracks.map((t) =>
          <div key={t.id} className="min-w-0">
            <TrackCard track={t} queue={tracks} />
            {lyricMatchIds.includes(t.id) && <p className="mt-1 text-xs text-muted-foreground">Matches lyrics</p>}
          </div>
          )}
          </div>
        </section>
      }

      {people.length > 0 &&
      <section className="search-result-section search-result-people" aria-label="People">
          <SectionTitle count={people.length}>
            <Users size={14} /> People
          </SectionTitle>
          <div className="search-result-rows space-y-1">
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
                  {(u.bio || u.location) &&
              <div className="text-xs text-foreground/50 truncate">
                      {u.bio || u.location}
                    </div>
              }
                </div>
              </Link>
          )}
          </div>
        </section>
      }

      {playlists.length > 0 &&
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