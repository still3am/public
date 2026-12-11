import {cachedPublicMetadata} from './publicMetadataCache.js';
import { base44 } from "@/api/base44Client";
import { normalizeSearch } from "@/lib/searchMatching";
import { splitArtistNames } from "@/lib/artistTracks";

let cached;
let pending;

export function getMusicNews() {
  if (cached?.expires > Date.now()) return Promise.resolve(cached.articles);
  pending ??= cachedPublicMetadata("music-news",()=>base44.functions.invoke("musicNews", {}).then(response => {
    if (!Array.isArray(response.data?.articles)) throw Error("Music news is unavailable");
    const articles = response.data.articles;
    cached = { articles, expires: Date.now() + 15 * 60 * 1000 };
    return articles;
  }),15*60*1000).finally(() => { pending = undefined; });
  return pending;
}

const genreAliases = {
  "r b": ["rnb", "rhythm and blues"],
  "hip hop": ["rap"],
  "edm": ["electronic dance music"],
};

export function selectGenreNews(articles, genre, tracks) {
  const name = normalizeSearch(genre);
  const phrases = [name, ...(genreAliases[name] || [])].filter(Boolean);
  const artists = new Set(tracks.flatMap(track => splitArtistNames(track.artist))
    .map(normalizeSearch).filter(name => name.length >= 4 && (name.includes(" ") || name.length >= 5)));
  const matched = articles.filter(article => {
    const words = " " + normalizeSearch(article.title + " " + article.topics) + " ";
    if (phrases.some(phrase => words.includes(" " + phrase + " "))) return true;
    for (const artist of artists) {
      if (words.includes(" " + artist + " ")) return true;
    }
    return false;
  });
  return matched.length ? matched.slice(0, 8) : articles.slice(0, 6);
}
