import {fuzzySongs,fuzzyArtists} from './fuzzySongs.js';
import {readAllPages} from "@/lib/readPages";
import {scoreTrack,searchScore,normalizeSearch,hasProviderLyrics,LYRIC_MATCH_SCORE} from "@/lib/searchMatching";
import { base44,playlistDatabase } from "@/api/base44Client";
import { audience,publishedPage,getPublishedTracks,getArtists,peekPublishedTracks } from "@/lib/catalogCache";
import { splitArtistNames } from "@/lib/artistTracks";

// Narrow on the server, then rank across title and artist together. Cached
// catalog reads also recover spelling variations and missing artist records.

const rows = value => Array.isArray(value) ? value : Array.isArray(value?.items) ? value.items : [];
const TRACK_LIMIT = 40;
const PLAYLIST_LIMIT = 20; // public playlists the server returns per search
const ARTIST_SCAN = 50; // artist records the server may return per search
const ARTIST_SHOWN = 20; // ranked, de-duplicated artist rows actually surfaced
const COVER_SCAN = 200; // artwork page size
const COVER_PAGE_BUDGET = 2; // optional artwork must not delay all search results

function escapeRegex(input) {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function contains(field, pattern) {
  return { [field]: { $regex: pattern, $options: "i" } };
}

// Same normalization the Public Record page uses, so a row and the page it
// opens always agree on what counts as the same artist.
function normalizeName(name) {
  return (name || "").trim().replace(/\s+/g, " ").toLowerCase();
}

// Each source is read independently: one failing (rate limit, offline) must not
// blank the others, but the caller still learns whether the main list failed so
// an unreachable search is never reported as "no results".
const read = (promise) =>
  promise
    .then((value) => ({ ok: true, value }))
    .catch(() => ({ ok: false, value: null }));

// The server narrows the results; inside that page we rank the closest matches
// first so suggestions feel right while the user is still typing.
function rank(track, lower) {
  const title = (track.title || "").toLowerCase();
  const artist = (track.artist || track.uploader_name || "").toLowerCase();
  if (title.startsWith(lower)) return 4;
  if (title.includes(lower)) return 3;
  if (artist.startsWith(lower)) return 2;
  if (artist.includes(lower)) return 1;
  return 0;
}

function scoreArtist(artist,query){
 const aliases=Array.isArray(artist.aliases)?artist.aliases:typeof artist.aliases==='string'?artist.aliases.split(/[,;|]/):[];
 return Math.max(searchScore(artist.name,query),...aliases.map(alias=>searchScore(alias,query)));
}
// Name matches outrank bio / location matches, so the artist the user is
// actually typing sits first instead of wherever the record was last touched.
function rankArtist(artist, lower) {
  const name = normalizeName(artist.name);
  if (!name) return 0;
  if (name === lower) return 4;
  if (name.startsWith(lower)) return 3;
  if (name.includes(lower)) return 2;
  return 1; // matched on bio or location only
}

// Playlists rank on their own name: one that starts with the term sits above one
// that only mentions it further along.
function rankPlaylist(playlist, lower) {
  const name = (playlist.name || "").toLowerCase();
  return name.startsWith(lower) ? 2 : 1;
}

// The catalogue holds several records per artist name (one per upload), so the
// list must collapse to a single row per artist — the most recently updated
// record wins, which is also the one the Public Record page resolves.
function pruneArtists(artists, lower) {
  const byName = new Map();
  for (const artist of artists) {
    const key = normalizeName(artist.name);
    if (key && !byName.has(key)) byName.set(key, {...artist});
    else if(key){
      const newest=byName.get(key);
      if(!newest.cover_art_url&&artist.cover_art_url)newest.cover_art_url=artist.cover_art_url;
      if(!newest.avatar_url&&artist.avatar_url)newest.avatar_url=artist.avatar_url;
    }
  }
  return [...byName.values()]
    .sort((a, b) => scoreArtist(b,lower)-scoreArtist(a,lower)||rankArtist(b, lower) - rankArtist(a, lower))
    .slice(0, ARTIST_SHOWN);
}

function creditPattern(name) {
  // Bounded by anything that is not a letter or digit, so "Yeat" matches the
  // credit inside "Yeat, Drake" but never the "yeat" inside "Yeats".
  return `(^|[^a-z0-9])${escapeRegex(name)}([^a-z0-9]|$)`;
}

// Missing artist artwork is filled from the artist's newest accessible track.
// Track permissions still control which covers this listener can retrieve. Two things have to hold for that to
// work: a track's artist tag often lists several credits at once ("Yeat, Drake"),
// so the match is made against each credited name, and the query is narrowed on
// the server to the artists actually on screen instead of scanning whichever
// covers happen to be newest — which left every older artist without an image.
function artworkName(value) {
  return String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[’‘]/g,"'").trim().replace(/\s+/g," ").toLowerCase();
}
function artworkCredits(track) {
  const raw=String(track.artist||"");
  const standard=raw.replace(/\s+[\[(]?(?:feat(?:uring)?\.?|ft\.?)\s+/gi,", ");
  const feature=String(track.title||"").match(/\b(?:feat(?:uring)?\.?|ft\.?)\s+([^)\]}]+)/i);
  return [...new Set([raw,...splitArtistNames(standard,false),...(feature?splitArtistNames(feature[1],false):[])].map(value=>artworkName(value.replace(/[)\]]\s*$/,""))).filter(Boolean))];
}
function cachedVisibleTracks(hidden){
  const denied=new Set(hidden);
  return peekPublishedTracks().filter(track=>track?.id&&!denied.has(track.uploader_id));
}
async function artistCovers(names,hidden) {
  const wanted=new Set(names.flatMap(name=>[name,...splitArtistNames(name,false)]).map(artworkName).filter(Boolean));
  const map=new Map();
  const add=track=>{
    const cover=String(track.cover_art_url||"").trim();
    if(!cover)return;
    for(const credit of artworkCredits(track)){
      if(!wanted.has(credit))continue;
      const list=map.get(credit)||[];
      if(list.length<4&&!list.includes(cover))map.set(credit,[...list,cover]);
    }
  };
  if(!wanted.size)return map;
  // Reuse authorized, currently visible catalog artwork before fetching any more.
  cachedVisibleTracks(hidden).forEach(add);
  if([...wanted].every(name=>(map.get(name)?.length||0)>=1))return map;
  let cursor;
  for(let page=0;page<COVER_PAGE_BUDGET;page++){
    const res=await read(publishedPage({
      cover_art_url:{$exists:true,$ne:""},
      $or:[...new Set(names.flatMap(name=>[name,...splitArtistNames(name,false)]))].flatMap(name=>{
        const pattern=creditPattern(name.trim()).replace(/\s+/g,"\\s+").replace(/[’‘]/g,"['’‘]");
        return [{artist:{$regex:pattern,$options:"i"}},{title:{$regex:pattern,$options:"i"}}];
      })
    },{sort:"-created_date",limit:COVER_SCAN,fields:["artist","title","cover_art_url"],...(cursor?{cursor}:{})},hidden));
    if(!res.ok)break;
    rows(res.value).forEach(add);
    if([...wanted].every(name=>(map.get(name)?.length||0)>=1)||Array.isArray(res.value)||!res.value?.has_more||!res.value?.next_cursor)break;
    cursor=res.value.next_cursor;
  }
  return map;
}
function coversFor(artist,covers) {
  const keys=[artist.name,...splitArtistNames(artist.name,false)].map(artworkName);
  return [...new Set(keys.flatMap(key=>covers.get(key)||[]))];
}

export async function searchPeople(q,hidden) {
  const term=String(q||"").trim().replace(/^@/,"").slice(0,100);
  if(term.length<2)return {data:{results:[]}};
  try{
    const pattern=escapeRegex(term);
    const denied=new Set(Array.isArray(hidden)?hidden:await audience());
    const page=await base44.entities.PublicProfile.filter({visible:true,$or:[contains("display_name",pattern),contains("full_name",pattern),contains("username",pattern)]},{sort:"-updated_date",limit:50,fields:["user_id","display_name","full_name","username","avatar_url","is_public_admin","friends_family_badge","is_artist","creator_role","profile_background_colors","profile_background_motion","profile_background_speed"]});
    let candidates=rows(page).filter(row=>!denied.has(row.user_id));
    const personScore=row=>Math.max(searchScore(row.username,term),searchScore(row.display_name,term),searchScore(row.full_name,term));
    // Exact direct matches need no expensive fuzzy directory scan. The literal
    // query already contains matching names; fuzzy fallback serves misses.
    if(candidates.length<5&&term.length>=3&&!candidates.some(row=>personScore(row)===100)){
      const broader=await readAllPages(opts=>base44.entities.PublicProfile.filter({visible:true},{...opts,fields:["user_id","display_name","full_name","username","avatar_url","is_public_admin","friends_family_badge","is_artist","creator_role","profile_background_colors","profile_background_motion","profile_background_speed"]}));
      candidates=[...new Map([...candidates,...broader.filter(row=>!denied.has(row.user_id)&&personScore(row)>0)].map(row=>[row.user_id,row])).values()];
    }
    // Rank using the full name before deliberately projecting it away.
    const results=candidates.filter(row=>!denied.has(row.user_id)).sort((a,b)=>personScore(b)-personScore(a)).slice(0,50).map(row=>({id:row.user_id,username:row.username||"",display_name:row.display_name||row.full_name||"",avatar_url:row.avatar_url||"",is_public_admin:row.is_public_admin,friends_family_badge:row.friends_family_badge,is_artist:row.is_artist,creator_role:row.creator_role,profile_background_colors:row.profile_background_colors,profile_background_motion:row.profile_background_motion,profile_background_speed:row.profile_background_speed}));
    return {data:{results}};
  }catch(primary){throw primary;}
}

async function runSearch(query,scope="all",uid="") {
  const Q = query.trim();
  if (!Q) return { tracks: [], artists: [], people: [], playlists: [], failed: false };

  if(scope==="people"){
    if(Q.length<2)return {tracks:[],artists:[],people:[],playlists:[],failed:false,peopleFailed:false};
    const response=await read(searchPeople(Q));
    return {tracks:[],artists:[],people:response.value?.data?.results||[],playlists:[],failed:false,peopleFailed:!response.ok};
  }
  const pattern = escapeRegex(Q);
  const lower = Q.toLowerCase();
  const tokens = [...new Set(normalizeSearch(Q).split(" ").filter(Boolean))].slice(0, 20);
  const metadataMatch = tokens.map(token => ({
    $or: ["title", "artist"].map(field => contains(field, escapeRegex(token))),
  }));

  const hidden=await audience();
  async function personalMatches(){
    if(!uid)return [];
    const me=await base44.auth.me();
    if(!me?.id||me.id!==uid||me.disabled||me.is_blocked)throw Error("Account unavailable");
    const page=await playlistDatabase.entities.Track.filter({
      uploader_id:uid,is_published:false,library_status:{$ne:'removed'},
      $or:[contains('title',pattern),contains('artist',pattern)]
    },{sort:'-created_date',limit:40});
    return rows(page).filter(t=>t.uploader_id===uid && t.is_published===false && t.library_status!=='removed')
      .map(t=>({...t,_personal:true,_private_audio:!!t._private_audio||!t.audio_url}));
  }
  const [personal,trackRes, artistRes, peopleRes, playlistRes] = await Promise.all([
    read(personalMatches()),
    read(
      publishedPage(
        {
          is_published: true,
          $or: [
            ...(metadataMatch.length ? [{ $and: metadataMatch }] : []),
            contains("title", pattern),
            contains("artist", pattern),
            ...(tokens.length >= 2 && Q.length >= 5?[contains("lyrics_text", Q.split(/\s+/).map(escapeRegex).join("\\s+"))]:[]),
          ],
        },
        { sort: "-play_count", limit: TRACK_LIMIT },hidden
      )
    ),
    read(
      base44.entities.Artist.filter(
        {
          $or: [
            contains("name", pattern),
            contains("aliases", pattern),
            contains("bio", pattern),
            contains("location", pattern),
          ],
        },
        { sort: "-updated_date", limit: ARTIST_SCAN }
      )
    ),
    read(searchPeople(lower,hidden)),
    read(
      base44.entities.Playlist.filter(
        // A playlist belongs in the results only when the term matches the
        // playlist itself — a description that happens to mention the term is not
        // a search for that playlist.
        { is_public: true, ...contains("name", pattern) },
        { sort: "-created_date", limit: PLAYLIST_LIMIT }
      )
    ),
  ]);

  const serverTracks = rows(trackRes.value);
  const serverArtists = rows(artistRes.value);
  const strongTrackMatch = serverTracks.some(track => scoreTrack(track, Q) >= LYRIC_MATCH_SCORE);
  const strongArtistMatch = serverArtists.some(artist => scoreArtist(artist, Q) >= 70);
  const shouldReadCatalog = Q.length >= 3 && (!strongTrackMatch || (tokens.length >= 2 && hasProviderLyrics()));
  const [catalogResult, artistCatalogResult] = await Promise.all([
    shouldReadCatalog ? read(getPublishedTracks()) : null,
    Q.length >= 3 && !strongTrackMatch && !strongArtistMatch ? read(getArtists()) : null,
  ]);
  const catalogOK = catalogResult?.ok;
  const artistCatalog = rows(artistCatalogResult?.value);
  // The popularity-limited server result can omit an exact, lower-play song.
  // Merge only already-authorized cached items, with fresh server rows winning.
  const denied=new Set(hidden);
  const candidates = [...new Map([...cachedVisibleTracks(hidden),...rows(catalogResult?.value),...serverTracks].filter(track=>track?.id&&!denied.has(track.uploader_id)).map(track => [track.id, track])).values()];
  const ranked = candidates.map(track => ({ track, score: scoreTrack(track, Q) }))
    .filter(({ score }) => score > 0);
  const minimum = ranked.some(({ score }) => score >= 100) ? 70 :
    ranked.some(({ score }) => score >= 60) ? 60 : 1;
  const selectedTracks = ranked.filter(({ score }) => score >= minimum)
    .sort((a, b) => b.score - a.score || rank(b.track, lower) - rank(a.track, lower) ||
      (b.track.play_count || 0) - (a.track.play_count || 0))
    .slice(0, TRACK_LIMIT);
  const tracks = selectedTracks.length ? selectedTracks.map(({ track }) => track) : fuzzySongs(candidates,Q,TRACK_LIMIT);
  const lyricMatchIds = selectedTracks.filter(({ score }) => score === LYRIC_MATCH_SCORE).map(({ track }) => track.id);
  const directArtistMatches=artistCatalog.filter(a=>scoreArtist(a,Q)>0);
  const artistMatches=directArtistMatches.length?directArtistMatches:fuzzyArtists(artistCatalog,Q,ARTIST_SHOWN);
  // A credited musician can have a working artist page before an Artist row
  // exists. Derive one result per matching credit, using the existing name route.
  const creditedArtists = new Map();
  for (const track of candidates) {
    const credits = String(track.artist || "").replace(/\s+[\[(]?(?:feat(?:uring)?\.?|ft\.?)\s+/gi, ", ");
    for (const rawName of splitArtistNames(credits, false)) {
      const name = rawName.replace(/[)\]]\s*$/, "").trim();
      const key = normalizeName(name);
      if (!key || searchScore(name, Q) <= 0) continue;
      const previous = creditedArtists.get(key);
      if (!previous || (!previous.cover_art_url && track.cover_art_url)) {
        creditedArtists.set(key, { id: "credit:" + key, name, cover_art_url: track.cover_art_url || "" });
      }
    }
  }
  const found=pruneArtists([...rows(artistRes.value),...artistMatches,...creditedArtists.values()],lower)
    .sort((a,b)=>scoreArtist(b,Q)-scoreArtist(a,Q));
  const covers = await artistCovers(found.filter(artist => !artist.avatar_url && !artist.cover_art_url).map(artist => artist.name),hidden);
  const artists = found.map((artist) => ({
    ...artist,
    cover_candidates: [...new Set([artist.avatar_url,artist.cover_art_url,...coversFor(artist,covers)].filter(value=>typeof value==="string"&&value.trim()))],
    cover_art_url: artist.cover_art_url || artist.avatar_url || coversFor(artist,covers)[0] || "",
  }));

  const playlists = [...(rows(playlistRes.value))].sort(
    (a, b) => rankPlaylist(b, lower) - rankPlaylist(a, lower)
  );

  return {
    tracks:[...rows(personal?.value),...tracks],
    lyricMatchIds,
    artists,
    people: peopleRes.value?.data?.results || [],
    playlists,
    failed: (!trackRes.ok&&!catalogOK)||!personal.ok,
    peopleFailed: !peopleRes.ok,
  };
}

// Repeating the same term — backspacing, retyping, or navigating back to the
// search page — must not re-fire this many requests, so an identical term is
// answered from the last few seconds of results and simultaneous calls for the
// same term share one request. A manual refresh passes `fresh` to go to the
// server regardless.
const RECENT_TTL = 5 * 60 * 1000;
const recent = new Map();
window.addEventListener("catalog:invalidate",()=>recent.clear());
window.addEventListener("lyrics:search-index-updated",()=>recent.clear());
window.addEventListener("account:cleared",()=>recent.clear());

export function globalSearch(query, { fresh = false,scope="all",uid="" } = {}) {
  const Q = query.trim();
  if (!Q)
    return Promise.resolve({
      tracks: [],
      artists: [],
      people: [],
      playlists: [],
      failed: false,
    });

  const key=uid+"::"+scope+"::"+Q;
  const now = Date.now();
  for (const [term, entry] of recent) {
    if (now - entry.at > RECENT_TTL) recent.delete(term);
  }

  if (!fresh) {
    const hit = recent.get(key);
    if (hit) return hit.promise;
  }

  const promise = runSearch(Q,scope,uid).then(result=>{if((result.failed||result.peopleFailed)&&recent.get(key)?.promise===promise)recent.delete(key);return result;}).catch(error=>{if(recent.get(key)?.promise===promise)recent.delete(key);throw error;});
  recent.set(key, { at: now, promise, result:null });
  promise.then(result=>{const entry=recent.get(key);if(entry?.promise===promise)entry.result=result;}).catch(()=>{});
  return promise;
}
export function peekSearch(query,scope="all",uid=""){const entry=recent.get(uid+"::"+scope+"::"+query.trim());return entry&&Date.now()-entry.at<RECENT_TTL?entry.result:null;}
