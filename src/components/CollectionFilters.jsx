import { useRef } from "react";
import { Search, X } from "lucide-react";

export default function CollectionFilters({query, setQuery, genre, setGenre, genres, count}) {
  const input = useRef(null);
  const active = Boolean(query || genre);
  function clear() {
    setGenre("");
    setQuery("");
    input.current?.focus();
  }
  return <div role="search" aria-label="Filter collection" className="pm-filters">
    <label>
      <Search aria-hidden="true" size={18}/>
      <input ref={input} type="search" aria-label="Title or artist" placeholder="Title or artist"
        value={query} onChange={event => setQuery(event.target.value)} />
    </label>
    <select aria-label="Genre" value={genre} onChange={event => setGenre(event.target.value)}>
      <option value="">All genres</option>
      {genres.map(value => <option key={value}>{value}</option>)}
    </select>
    {active && <button type="button" onClick={clear} aria-label="Clear filters"><X size={18} aria-hidden="true"/></button>}
    <span className="sr-only" role="status">{count} {count === 1 ? "song" : "songs"}</span>
  </div>;
}
