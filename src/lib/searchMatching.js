export function normalizeSearch(value){return String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");}
export function editDistance(a,b){
 if(Math.abs(a.length-b.length)>2)return 3;
 let before=Array.from({length:b.length+1},(_,i)=>i),previous;
 for(let i=1;i<=a.length;i++){const row=[i];for(let j=1;j<=b.length;j++){row[j]=Math.min(row[j-1]+1,before[j]+1,before[j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])row[j]=Math.min(row[j],previous[j-2]+1);}previous=before;before=row;}return before[b.length];
}
// Numbers in names and titles carry identity: 3AM is not Sam, and
// a different number is not a spelling variation (e.g. 2024 vs 2025).
// Preserve literal/prefix search and alphabetic typo correction.
export function fuzzyTokenDistance(word,token){
 const digits=value=>(String(value).match(/\p{N}/gu)||[]).join("");
 if(digits(word)!==digits(token))return Infinity;
 return editDistance(word,token);
}
export function searchScore(value,query){
 const text=normalizeSearch(value),q=normalizeSearch(query);if(!q||!text)return 0;
 if(text===q)return 100;if(text.startsWith(q))return 90;if(text.includes(q))return 80;
 if(text.replaceAll(" ","").includes(q.replaceAll(" ","")))return 75;
 const words=text.split(" "),tokens=q.split(" ");
 if(tokens.every(t=>words.some(w=>w===t)))return 70;
 if(tokens.some(t=>t.length<3))return 0;
 return tokens.every(t=>words.some(w=>w.startsWith(t)||fuzzyTokenDistance(w,t)<=(t.length>=7?2:1)))?45:0;
}
function metadataScore(text, phrase, tokens) {
 if (!text || !phrase) return 0;
 if (text === phrase) return 100;
 const words = text.split(' ');
 const prefix = words.some((_, start) => tokens.every((token, index) => {
   const word = words[start + index];
   return word === token || (index === tokens.length - 1 && token.length >= 2 && word?.startsWith(token));
 }));
 if (prefix) return text.startsWith(phrase) ? 90 : 80;
 if (tokens.length > 1 && tokens.every(token => words.includes(token))) return 70;

 const missing = tokens.filter(token => !words.includes(token));
 return missing.length === 1 && missing[0].length >= 4 &&
   words.some(word => fuzzyTokenDistance(word, missing[0]) === 1) ? 40 : 0;
}

export const LYRIC_MATCH_SCORE = 60;
const providerLyrics = new Map();
export function clearProviderLyrics(){providerLyrics.clear();}

export function hasProviderLyrics() {
 return providerLyrics.size > 0;
}
const trackKey = track => JSON.stringify([track.id, track.title, track.artist, track.album_name, track.duration_seconds]);

export function rememberProviderLyrics(track, text) {
 if (!track.id || !text || providerLyrics.get(trackKey(track)) === text) return;
 if (providerLyrics.size >= 250) providerLyrics.delete(providerLyrics.keys().next().value);
 providerLyrics.set(trackKey(track), text);
 if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
   window.dispatchEvent(new Event("lyrics:search-index-updated"));
 }
}

export function scoreTrack(track, query) {
 const phrase = normalizeSearch(query);
 if (!phrase) return 0;
 const tokens = phrase.split(' ');
 const title = normalizeSearch(track.title);
 const artist = normalizeSearch(track.artist);
 const metadata = Math.max(
   metadataScore(title, phrase, tokens),
   metadataScore(artist, phrase, tokens) * 1.1,
   metadataScore([artist, title].filter(Boolean).join(' '), phrase, tokens) * 1.05
 );
 if (metadata >= 70) return metadata;
 if (tokens.length >= 2 && phrase.length >= 5) {
   const sources = [track.lyrics_text, providerLyrics.get(trackKey(track))];
   if (sources.some(source => {
     const lyrics = normalizeSearch(String(source || '').replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g, ' '));
     return (' ' + lyrics + ' ').includes(' ' + phrase + ' ');
   })) return LYRIC_MATCH_SCORE;
 }
 return metadata;
}
