import {readLyricsSearch,saveLyricsSearch,clearLyricsSearchCache} from './lyricsProviderCache.js';
import { rememberProviderLyrics,clearProviderLyrics } from './searchMatching.js';
import {applyAlignedLyrics} from './alignedLyrics.js';
import {publicCatalogInfoAllowed} from './trackFacts.js';
import {resolvePublicLyricTrack,savedPrivateLyrics} from './lyricsLookupScope.js';
import {withReadTimeout} from './readTimeout.js';
const ROOT = 'https://lrclib.net';
const CLIENT = 'Public/1.0 (https://publicmusic.base44.app)';
const cache = new Map();
const choices = new Map();
const searches = new Map();
const signature = track => JSON.stringify([track.id,track.title,track.artist,track.album_name,track.duration_seconds]);
let accountGeneration=0;
if(typeof window!=="undefined")window.addEventListener("account:cleared",()=>{accountGeneration++;cache.clear();choices.clear();for(const entry of searches.values())entry.controller.abort();searches.clear();clearLyricsSearchCache();clearProviderLyrics();});
export function chooseLyricsCatalogMatch(track,row) {
 if(!publicCatalogInfoAllowed(track))throw new Error('A public song is required to select provider lyrics.');
 if(!Number.isSafeInteger(row?.id)||!(lyricsResult(row)?.available||row?.instrumental===true))throw new Error("Choose a lyrics record first.");
 if(choices.size>=50)choices.delete(choices.keys().next().value);
 choices.set(signature(track),{...row});
 if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent("lyrics:changed",{detail:{trackId:track.id}}));
}
export function clearLyricsCatalogMatch(track) {
 choices.delete(signature(track));
 if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent("lyrics:changed",{detail:{trackId:track.id}}));
}
// Share a lookup between the song page and player. Cancelling one viewer must
// not cancel the other's request; cancel the provider only after both leave.
function joinSearch(entry,signal) {
 entry.consumers++;
 return new Promise((resolve,reject)=>{
  let finished=false;
  const release=()=>{if(finished)return false;finished=true;signal?.removeEventListener('abort',abort);entry.consumers--;if(!entry.consumers)entry.controller.abort();return true;};
  const abort=()=>{if(release())reject(cancelled());};
  signal?.addEventListener('abort',abort,{once:true});
  if(signal?.aborted){abort();return;}
  entry.promise.then(value=>{if(release())resolve(value);},error=>{if(release())reject(error);});
 });
}
let queue = Promise.resolve(), nextRequest = 0, cooldown = 0;
const cancelled = () => new DOMException('Cancelled', 'AbortError');
const normalize = value => String(value || '').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[’‘']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const cleanLyricsTitle = value => String(value||'').replace(/\s*[\[(](?:official\s+(?:audio|video|music\s+video|lyric\s+video)|lyrics?\s+video)[\])]\s*/gi,' ').replace(/\s+/g,' ').trim();
export const primaryLyricsArtist = value => String(value||'').split(/\s+(?:feat\.?|ft\.?|featuring|with)\s+|,\s*|\s+&\s+|\s+x\s+/i)[0].trim();
const baseTitle = value => cleanLyricsTitle(value).replace(/\s*[\[(](?:feat\.?|ft\.?|featuring|with)\s+[^\])]+[\])]/gi,'').replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i,'').trim();
const version = value => (normalize(value).match(/\b(?:live|remix|acoustic|instrumental|slowed|sped up|nightcore|karaoke|demo|radio edit|extended|edit|remastered)\b/g)||[]).sort().join('|');
function candidateScore(row,track) {
 const title=normalize(baseTitle(track.title)),artist=normalize(track.artist),duration=Number(track.duration_seconds)||0;
 if(!title||!artist||normalize(baseTitle(row.trackName))!==title||version(row.trackName)!==version(track.title))return -1;
 const artistKey=value=>normalize(value).replace(/\b(?:and|feat|ft|featuring|with)\b/g,' ').replace(/\s+/g,' ').trim();
 const creditNames=value=>String(value||'').split(/\s+(?:feat\.?|ft\.?|featuring|with|and|x)\s+|,\s*|\s+&\s+/i).map(normalize).filter(Boolean);
 const expectedCredits=creditNames(track.artist),foundCredits=creditNames(row.artistName);
 if(expectedCredits.length>1&&foundCredits.length>1&&!expectedCredits.every(name=>foundCredits.includes(name)))return -1;
 const exactArtist=artistKey(row.artistName).split(" ").sort().join(" ")===artistKey(track.artist).split(" ").sort().join(" ");
 if(!exactArtist||!artist){if(normalize(primaryLyricsArtist(row.artistName))!==normalize(primaryLyricsArtist(track.artist)))return -1;}
 const difference=duration?Math.abs(Number(row.duration)-duration):0;
 if(duration&&(!Number.isFinite(difference)||difference>Math.min(5,Math.max(2,duration*.012))))return -1;
 const result=lyricsResult(row,Number(row.duration)||duration);
 if(!result?.available&&!row.instrumental)return -1;
 return 100+(exactArtist?30:20)+(result?.record?20:0)+(track.album_name&&normalize(row.albumName)===normalize(track.album_name)?8:0)-difference;
}
export function rankLyricsCandidates(rows,track) {
 const duration=Number(track.duration_seconds)||0;
 const scores=new Map(rows.map(row=>[row,candidateScore(row,track)]));
 return [...rows].sort((a,b)=>scores.get(b)-scores.get(a)||Number(normalize(b.trackName)===normalize(cleanLyricsTitle(track.title)))-Number(normalize(a.trackName)===normalize(cleanLyricsTitle(track.title)))||Number(normalize(b.artistName)===normalize(track.artist))-Number(normalize(a.artistName)===normalize(track.artist))||(duration?Number(Math.abs(b.duration-duration)<=2)-Number(Math.abs(a.duration-duration)<=2):0)||Number(!!b.syncedLyrics)-Number(!!a.syncedLyrics)||(duration?Math.abs(a.duration-duration)-Math.abs(b.duration-duration):0));
}
const text = value => typeof value === 'string' ? value.slice(0,100000).trim() : '';
/** @param {string} path @param {{signal?:AbortSignal}} options */
async function request(path, {signal} = {}) {
  const job = queue.catch(()=>{}).then(async()=>{
    if(signal?.aborted)throw cancelled();
    if(Date.now()<cooldown)throw new Error('Lyrics service is busy. Please retry later.');
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,nextRequest-Date.now())));
    if(signal?.aborted)throw cancelled();
    const controller=new AbortController();
    const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(()=>controller.abort(),12000);
    try {
      const response=await fetch(ROOT+path,{headers:{'Lrclib-Client':CLIENT},signal:controller.signal});
      if(response.status===429||(response.status===503&&response.headers?.get?.('Retry-After'))){const header=response.headers?.get?.('Retry-After'),seconds=Number(header),date=Date.parse(header||'');const delay=header&&Number.isFinite(seconds)?Math.max(1000,seconds*1000):Number.isFinite(date)?Math.max(1000,date-Date.now()):60000;cooldown=Date.now()+delay;throw Object.assign(new Error('Lyrics service is busy. Please retry later.'),{stopLookup:true});}
      if(!response.ok)throw Object.assign(new Error(response.status>=500?'Lyrics could not load: the lyrics service is temporarily unavailable. Please retry.':'Lyrics could not load. Please retry.'),{stopLookup:response.status===502||response.status===504});
      return await response.json();
    } catch(error){if(signal?.aborted)throw cancelled();if(error.name==='AbortError')throw Object.assign(new Error('Lyrics lookup timed out. Please retry.'),{stopLookup:true});if(error instanceof TypeError)throw Object.assign(new Error('The lyrics service could not be reached. Retrying shortly.'),{stopLookup:true});throw error;}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);nextRequest=Date.now()+300;}
  });
  queue=job.then(()=>{},()=>{});return job;
}
// Keep provider word timing when enhanced LRC supplies it; never estimate it.
function parseWordStamps(row,offset) {
 const body=row.replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g,'');
 const marks=[...body.matchAll(/<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g)];
 if(!marks.length||body.slice(0,marks[0].index).trim())return null;
 /** @type {Array<{text:string,start_time_ms:number,end_time_ms?:number}>} */
 const words=[];
 let previousStart=-1;
 for(let i=0;i<marks.length;i++){
  const mark=marks[i];if(Number(mark[2])>=60)return null;
  const start=Math.max(0,Math.round((Number(mark[1])*60+Number(mark[2])+Number('0.'+(mark[3]||'0')))*1000-offset));
  if(start<=previousStart)return null;
  previousStart=start;
  const value=body.slice(mark.index+mark[0].length,marks[i+1]?.index??body.length);
  // An empty stamp closes the preceding word. Later stamps must not extend
  // the word's highlight across a real silent interval.
  if(words.length&&words[words.length-1].end_time_ms===undefined)words[words.length-1].end_time_ms=start;
  if(value.trim())words.push({text:value,start_time_ms:start});
 }
 return words.length?words:null;
}
export function parseLrc(value, duration = 0) {
  if(typeof value!=='string')return [];
  const offset=Number(value.match(/\[offset:([+-]?\d+)\]/i)?.[1])||0;
  const lines=[];
  for(const row of value.slice(0,100000).replace(/\r\n?/g,'\n').split('\n')){
    const stamps=[...row.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    const lyric=row.replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g,'').replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g,'').trim();
    const words=stamps.length===1?parseWordStamps(row,offset):null;
    for(const stamp of stamps){if(Number(stamp[2])>=60)continue;const ms=Math.max(0,Math.round((Number(stamp[1])*60+Number(stamp[2])+Number('0.'+(stamp[3]||'0')))*1000-offset));if(duration>0&&ms>duration*1000+2000)continue;lines.push({text:lyric||'♪',start_time_ms:ms,...(words?{words}: {})});}
    if(lines.length>=2000)break;
  }
  const grouped=[];
  for(const line of lines.sort((a,b)=>a.start_time_ms-b.start_time_ms)){
   const previous=grouped.at(-1);
   if(previous?.start_time_ms===line.start_time_ms){if(previous.text===line.text){if(!previous.words&&line.words)previous.words=line.words;}else if(previous.text==='♪'){previous.text=line.text;if(line.words)previous.words=line.words;else delete previous.words;}else if(line.text!=='♪'){previous.text+=' / '+line.text;delete previous.words;}continue;}
   grouped.push({...line});
  }
  return grouped.slice(0,2000).map((line,index,all)=>{
   const end=all[index+1]?.start_time_ms??Math.max(line.start_time_ms+1000,Math.round(duration*1000)||line.start_time_ms+4000);
   const words=line.words?.map(word=>({...word,end_time_ms:word.end_time_ms??end}));
   const valid=words?.every(word=>word.start_time_ms>=line.start_time_ms&&word.end_time_ms>word.start_time_ms&&word.end_time_ms<=end);
   const rest={...line};delete rest.words;
   return {...rest,end_time_ms:end,...(valid?{words,preserve_word_spacing:true}:{})};
  });
}
export function selectLyricsMatch(rows,track) {
 const matches=rows.map(row=>({row,score:candidateScore(row,track)})).filter(item=>item.score>=0).map(item=>({...item,aligned:track.audio_url?applyAlignedLyrics(lyricsResult(item.row,track.duration_seconds),track)?.wordTimedLines||0:0})).sort((a,b)=>b.aligned-a.aligned||b.score-a.score);
 if(!Number(track.duration_seconds)&&new Set(matches.map(item=>Math.round(Number(item.row.duration)))).size>1)return null;
 return matches[0]?.row||null;
}
/** @param {any} track @param {{signal?:AbortSignal,broad?:boolean,titleOnly?:boolean,fresh?:boolean}} options @returns {Promise<any[]>} */
export async function searchLyricsCatalog(track, {signal,broad=false,titleOnly=false,fresh=false} = {}) {
  if(signal?.aborted)throw cancelled();
  if(!publicCatalogInfoAllowed(track))return [];
  const title=cleanLyricsTitle(track.title).slice(0,200),artist=String(track.artist||'').trim().slice(0,200);
  if(!title||!artist)return [];
  if(signal?.aborted)throw cancelled();
  const key=JSON.stringify([title,artist,broad,titleOnly]);const saved=cache.get(key);
  if(!fresh&&saved&&saved.until>Date.now())return saved.rows.map(row=>({...row}));
  const stored=!fresh?readLyricsSearch(key):null;if(stored){cache.set(key,{until:Date.now()+600000,rows:stored});return stored.map(row=>({...row}));}
  let entry=searches.get(key);
  if(!entry||entry.controller.signal.aborted){
    entry={controller:new AbortController(),consumers:0,promise:null};
    const current=entry,generation=accountGeneration;
    current.promise=(async()=>{
      const result=await request('/api/search?'+new URLSearchParams(titleOnly?{q:title}:broad?{q:title+' '+artist}:{track_name:title,artist_name:artist}),{signal:current.controller.signal});
      if(!Array.isArray(result))throw new Error('Unexpected lyrics response. Please retry.');
      const rows=result.filter(row=>row&&typeof row==='object'&&Number.isSafeInteger(row.id)&&row.id>0).slice(0,200).map(row=>({...row,plainLyrics:text(row.plainLyrics),syncedLyrics:text(row.syncedLyrics)}));
      if(cache.size>=50)cache.delete(cache.keys().next().value);
      if(generation===accountGeneration&&!current.controller.signal.aborted){cache.set(key,{until:Date.now()+(rows.length?600000:30000),rows});saveLyricsSearch(key,rows);}
      return rows;
    })().finally(()=>{if(searches.get(key)===current)searches.delete(key);});
    searches.set(key,current);
  }
  return joinSearch(entry,signal).then(rows=>rows.map(row=>({...row})));
}
/** @param {any} track @param {{signal?:AbortSignal}} options */
export async function searchLyricsOptions(track,{signal}={}) {
 const generation=accountGeneration;
 track=await lookupPublicScope(track,{signal},generation);
 if(generation!==accountGeneration||signal?.aborted)throw cancelled();
 if(!track)return [];
 let rows=[],failure=null;
 try{rows=await searchLyricsCatalog(track,{signal});}catch(error){if(signal?.aborted||error.name==='AbortError')throw error;failure=error;}
 if(!rows.some(row=>lyricsResult(row)?.available||row.instrumental===true)){
  try{rows.push(...await searchLyricsCatalog({...track,title:baseTitle(track.title),artist:primaryLyricsArtist(track.artist)},{signal,broad:true}));}
  catch(error){if(signal?.aborted||error.name==='AbortError')throw error;failure=error;}
 }
 if(generation!==accountGeneration||signal?.aborted)throw cancelled();
 if(!rows.length&&failure)throw failure;
 return rankLyricsCandidates([...new Map(rows.map(row=>[row.id,row])).values()],track);
}
export function lyricsResult(row, duration = 0) {
  if(!row)return null;
  const lines=parseLrc(row.syncedLyrics,Number(duration)||Number(row.duration)||0);
  const plain=text(row.plainLyrics)||lines.filter(line=>line.text!=='♪').map(line=>line.text).join('\n');
  const timed=lines.length>=2&&lines.some(line=>line.text!=='♪')&&lines.some(line=>line.start_time_ms>lines[0].start_time_ms);
  return {text:plain,record:timed?{lines}:null,source:'LRCLIB',sourceId:row.id,instrumental:row.instrumental===true,available:!!plain||lines.length>0};
}
/** @param {any} track @param {{signal?:AbortSignal}} options */
async function findLyricsCatalogRaw(track, options = {}) {
  if(options.signal?.aborted)throw cancelled();
  const chosen=choices.get(signature(track));
  if(chosen)return lyricsResult(chosen,chosen.duration);
  const rows=[];let failure=null;
  const lookup=async(input,settings)=>{try{return await searchLyricsCatalog(input,settings);}catch(error){if(options.signal?.aborted||error.name==='AbortError'||error.stopLookup)throw error;failure=error;return [];}};
  rows.push(...await lookup(track,options));
  let best=selectLyricsMatch(rows,track);
  if(lyricsResult(best,track.duration_seconds)?.record)return lyricsResult(best,track.duration_seconds);
  const alternate={...track,title:baseTitle(track.title),artist:primaryLyricsArtist(track.artist)};
  if(alternate.title!==cleanLyricsTitle(track.title)||alternate.artist!==track.artist){
   rows.push(...await lookup(alternate,options));best=selectLyricsMatch(rows,track);
   if(lyricsResult(best,track.duration_seconds)?.record)return lyricsResult(best,track.duration_seconds);
  }
  rows.push(...await lookup(alternate,{...options,broad:true}));
  best=selectLyricsMatch(rows,track);
  // Some catalog searches index names without accents. Try that spelling only
  // after the original queries, then validate against the original recording.
  const unaccent=value=>String(value||'').normalize('NFD').replace(/\p{M}/gu,'');
  const spelling={...alternate,title:unaccent(alternate.title),artist:unaccent(alternate.artist)};
  if(!lyricsResult(best,track.duration_seconds)?.record&&(spelling.title!==alternate.title||spelling.artist!==alternate.artist)){
   rows.push(...await lookup(spelling,options));best=selectLyricsMatch(rows,track);
  }
  // A punctuation-neutral query finds uploads whose artist/title formatting
  // differs from the catalog. A final title-only query recovers collaborations
  // indexed under a different lead artist. Both retain original match guards.
  if(!lyricsResult(best,track.duration_seconds)?.record){
   const simple={...alternate,title:normalize(alternate.title),artist:normalize(alternate.artist)};
   if(simple.title!==alternate.title||simple.artist!==alternate.artist){
    rows.push(...await lookup(simple,{...options,broad:true}));best=selectLyricsMatch(rows,track);
   }
  }
  if(!lyricsResult(best,track.duration_seconds)?.record){
   rows.push(...await lookup(alternate,{...options,titleOnly:true}));best=selectLyricsMatch(rows,track);
  }
  const result=lyricsResult(best,track.duration_seconds);
  if(!result&&failure)throw failure;
  return result;
}


// Published, owner-submitted lyrics are a fallback only. A valid API timeline
// (or an explicit provider selection/instrumental designation) remains primary.
// Scope the native read to one currently accessible, rights-confirmed song and
// never expose pending, private, other-upload or out-of-sync lyric records.
const lyricRows=value=>Array.isArray(value)?value:Array.isArray(value?.items)?value.items:[];
const normalizedApprovedText=value=>String(value||'').split(/\r?\n/).map(line=>line.trim().replace(/\s+/g,' ')).filter(Boolean).join('\n');
export function selectApprovedLyricsFallback(track,records,expectedId,durationSeconds){
 if(track?.id!==expectedId||track.is_published!==true||track.approval_status!=='approved'||track.rights_confirmed!==true||typeof track.uploader_id!=='string'||!track.uploader_id)return null;
 const plain=String(track.lyrics_text||'').trim(),normalized=normalizedApprovedText(plain);
 if(!normalized||plain.length>100000)return null;
 const duration=Number(durationSeconds)||Number(track.duration_seconds)||0,limit=duration>0?(duration+2)*1000:Infinity;
 for(const record of records||[]){
  if(record?.track_id!==expectedId||record.uploader_id!==track.uploader_id||record.status!=='approved'||record.out_of_sync!==false||!Array.isArray(record.lines)||record.lines.length<2||record.lines.length>2000)continue;
  let last=-1,good=true;
  const lines=[];
  for(const line of record.lines){
   const start=line?.start_time_ms,end=line?.end_time_ms,value=line?.text;
   if(typeof value!=='string'||!value.trim()||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start<last||end<=start||end>limit){good=false;break;}
   last=start;
   const safe={text:value,start_time_ms:start,end_time_ms:end};
   if(Array.isArray(line.words)&&line.words.length){
    let prev=start;
    const valid=line.words.every(w=>{const ok=typeof w?.text==='string'&&!!w.text.trim()&&Number.isSafeInteger(w.start_time_ms)&&Number.isSafeInteger(w.end_time_ms)&&w.start_time_ms>=prev&&w.end_time_ms>w.start_time_ms&&w.end_time_ms<=end;prev=w?.end_time_ms;return ok;});
    if(valid)safe.words=line.words.map(w=>({text:w.text,start_time_ms:w.start_time_ms,end_time_ms:w.end_time_ms}));
   }
   lines.push(safe);
  }
  if(good&&lines.some(line=>line.start_time_ms>lines[0].start_time_ms)&&normalizedApprovedText(lines.map(line=>line.text).join('\n'))===normalized)return {available:true,text:plain,record:{lines},source:'PUBLIC approved lyrics',instrumental:false};
 }
 return {available:true,text:plain,record:null,source:'PUBLIC approved lyrics',instrumental:false};
}
async function findApprovedPublicLyrics(track,options,generation){
 const assertCurrent=()=>{if(generation!==accountGeneration||options.signal?.aborted)throw cancelled();};
 assertCurrent();
 if(typeof track?.id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(track.id))return null;
 const {base44,readTrackMetadata}=await import('../api/base44Client.js');
 assertCurrent();
 const condition={id:track.id,is_published:true,approval_status:'approved',rights_confirmed:true};
 const fields=['id','uploader_id','is_published','approval_status','rights_confirmed','lyrics_text','duration_seconds'];
 const rows=lyricRows(await readTrackMetadata(condition,{limit:1,fields}));
 assertCurrent();
 const current=rows[0],plainFallback=selectApprovedLyricsFallback(current,[],track.id,track.duration_seconds);
 if(!plainFallback)return null;
 let records=[];
 try{records=lyricRows(await base44.entities.Lyrics.filter({track_id:track.id,uploader_id:current.uploader_id,status:'approved',out_of_sync:false},{sort:'-updated_date',limit:3,fields:['track_id','uploader_id','status','out_of_sync','lines']}));}
 catch(error){assertCurrent();if([401,403,404].includes(Number(error?.status??error?.response?.status)))return null;}
 assertCurrent();
 const confirmed=lyricRows(await readTrackMetadata(condition,{limit:1,fields}))[0];
 assertCurrent();
 if(confirmed?.uploader_id!==current.uploader_id||normalizedApprovedText(confirmed?.lyrics_text)!==normalizedApprovedText(current.lyrics_text))return null;
 return selectApprovedLyricsFallback(confirmed,records,track.id,track.duration_seconds);
}

async function lookupPublicScope(track,options,generation){
 const assertCurrent=()=>{if(generation!==accountGeneration||options.signal?.aborted)throw cancelled();};
 assertCurrent();let result=null;
 try{result=await resolvePublicLyricTrack(track,async id=>{
  const {readTrackMetadata}=await import('../api/base44Client.js');assertCurrent();
  return withReadTimeout(readTrackMetadata({id,is_published:true,approval_status:'approved'},{limit:1,fields:['id','title','artist','is_published','approval_status']}),12000);
 });}catch(error){assertCurrent();if(error?.name==='AbortError')throw error;}
 assertCurrent();return result;
}

export async function findLyricsCatalog(track,options={}){
 const generation=accountGeneration;
 const original=track;
 track=await lookupPublicScope(track,options,generation);
 if(generation!==accountGeneration||options.signal?.aborted)throw cancelled();
 if(!track)return savedPrivateLyrics(original);
 let result=null,failure=null;
 try{result=await findLyricsCatalogRaw(track,options);}catch(error){if(generation!==accountGeneration||options.signal?.aborted||error?.name==='AbortError')throw cancelled();failure=error;}
 if(generation!==accountGeneration||options.signal?.aborted)throw cancelled();
 if (!choices.has(signature(track)) && !result?.instrumental) {
   rememberProviderLyrics(track, result?.text);
   if(!result?.record){
    let fallback=null;
    try{fallback=await findApprovedPublicLyrics(track,options,generation);}catch(error){if(generation!==accountGeneration||options.signal?.aborted||error?.name==='AbortError')throw cancelled();}
    if(generation!==accountGeneration||options.signal?.aborted)throw cancelled();
    if(fallback?.record||(!result?.available&&fallback?.available))return fallback;
   }
 }
 if(!result&&failure)throw failure;
 return applyAlignedLyrics(result,track);
}
