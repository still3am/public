import {buildCatalogMix} from './catalogMix.js';
const norm=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const hash=s=>{let n=2166136261;for(const char of s)n=Math.imul(n^char.charCodeAt(0),16777619);return n>>>0;};
export function generateLocalMix(options={}) {
  const {prompt='',taste={},rows=[],user,size=16}=options;
  const count=String(options.instruction||prompt).match(/\b(\d{1,2})\s+(?:(?!(?:minutes?|mins?|hours?|seconds?)\b)[\p{L}&-]+\s+){0,3}(?:songs?|tracks?)\b/iu);
  const seed=options.seed??globalThis.crypto?.randomUUID?.()??String(Date.now());
  const saved=new Set(taste.savedIds||[]),recent=new Set((taste.recent||[]).map(t=>t.id));
  const genres=new Set([...(taste.genres||[]),...(taste.recent||[]).map(t=>t.genre)].map(norm).filter(Boolean));
  const artists=new Set((taste.favoriteArtists||[]).map(norm));
  const rankScore=t=>Number(saved.has(t.id))*3+Number(genres.has(norm(t.genre)))*2+Number(artists.has(norm(t.artist)))*3-Number(recent.has(t.id))*2+hash(seed+':'+t.id)/4294967296;
  const allowAny=/\b(?:for me|surprise|random|play something|my taste|my favorites|my favourites)\b/i.test(prompt);
  const result=buildCatalogMix({...options,rows,user,size:Math.max(1,Math.min(60,count?Number(count[1]):size)),allowAny,rankScore});
  if(result.status!=='ready')throw Object.assign(Error(result.message||'Try a genre, artist or tempo.'),{code:'local_mix',suggestions:result.suggestions});
  return {...result.mix,note:result.note};
}
