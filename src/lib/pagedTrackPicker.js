import {displaySearch} from './displaySearch.js';
export const TRACK_PICKER_PAGE_SIZE=48;
export const TRACK_PICKER_FIELDS=['id','title','artist','uploader_name','uploader_id','cover_art_url','audio_url','duration_seconds','genre','explicit','is_published','approval_status','play_count','like_count','album_id','album_name','album_artist','track_number','disc_number','release_year','is_downloadable'];
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
const escape=word=>word.replace(/[.*+?^${\}()|[\]\\]/g,'\\$&');
const accents={a:'aàáâãäåāăą',c:'cçćč',e:'eèéêëēĕėęě',i:'iìíîïīĭį',n:'nñńň',o:'oòóôõöøōŏő',s:'sśšş',u:'uùúûüūŭůűų',y:'yýÿ',z:'zźżž',"'":"'’‘"};
function accentPattern(word){
 return [...word].map(ch=>accents[ch]?'['+accents[ch]+']':escape(ch)).join('');
}
export function pickerSearchQuery(query){
 const words=displaySearch(query).split(' ').filter(Boolean).slice(0,8);
 return words.length?{$and:words.map(word=>({$or:['title','artist','uploader_name','genre'].map(field=>({[field]:{$regex:accentPattern(word.slice(0,48)),$options:'i'}}))}))}:{};
}
const matches=(row,query)=>displaySearch(query).split(' ').filter(Boolean).every(word=>displaySearch([row.title,row.artist,row.uploader_name,row.genre].join(' ')).includes(word));
export function pickerPlan({scope='all',uid='',query='',savedIds=[],ownIds=[],momentMode=false,hideExplicit=false}={}){
 const shared={is_published:true,approval_status:'approved',...(hideExplicit?{explicit:{$ne:true}}:{}),...(momentMode?{audio_url:{$exists:true,$ne:''}}:{})},search=pickerSearchQuery(query);
 const queryFor=rule=>({$and:[shared,search,rule]});
 const sort=scope==='popular'?'-play_count':'-created_date';
 if(scope==='library'){
  const ids=[...new Set(savedIds.filter(validId))],batches=[];
  for(let offset=0;offset<ids.length;offset+=150)batches.push(queryFor({id:{$in:ids.slice(offset,offset+150)}}));
  return {sort,batches,query,scope};
 }
 if(scope==='own'){
  if(!validId(uid))return {sort,batches:[],query,scope};
  const ids=[...new Set(ownIds.filter(validId))].slice(0,150);
  return {sort,batches:[queryFor(ids.length?{$or:[{uploader_id:uid},{id:{$in:ids}}]}:{uploader_id:uid})],query,scope};
 }
 return {sort,batches:[queryFor({})],query,scope};
}
export function pickableTracks(rows,{query='',scope='all',uid='',libraryIds=[],ownIds=[],hidden=[],momentMode=false,hideExplicit=false}={}){
 const saved=new Set(libraryIds),own=new Set(ownIds),blocked=new Set(hidden),dedupe=new Map();
 for(const raw of rows||[]){
  if(!validId(raw?.id)||raw.is_published!==true||raw.approval_status!=='approved'||blocked.has(raw.uploader_id)||hideExplicit&&raw.explicit===true)continue;
  if(momentMode&&(raw._private_audio||Number(raw.duration_seconds)>0&&Number(raw.duration_seconds)<3))continue;
  if(scope==='library'&&!saved.has(raw.id)||scope==='own'&&raw.uploader_id!==uid&&!own.has(raw.id)||!matches(raw,query))continue;
  const prev=dedupe.get(raw.id);dedupe.set(raw.id,{...prev,...raw,cover_art_url:raw.cover_art_url||prev?.cover_art_url||''});
 }
 const tracks=[...dedupe.values()];
 if(scope==='popular')tracks.sort((a,b)=>(Number(b.play_count)||0)-(Number(a.play_count)||0));
 return tracks;
}
export function nextPickerPage(plan,page,position={batch:0,cursor:null,legacy:0}){
 const rows=Array.isArray(page)?page:page?.items;
 if(!Array.isArray(rows))throw Error('Music could not finish loading.');
 let next;
 if(Array.isArray(page)){
  next=rows.length===TRACK_PICKER_PAGE_SIZE?{batch:position.batch,cursor:null,legacy:(position.legacy||0)+rows.length}:null;
 }else if(page.has_more){
  if(typeof page.next_cursor!=='string'||!page.next_cursor||page.next_cursor===position.cursor)throw Error('Music pagination did not advance.');
  next={batch:position.batch,cursor:page.next_cursor,legacy:0};
 }
 if(!next&&position.batch+1<plan.batches.length)next={batch:position.batch+1,cursor:null,legacy:0};
 return {rows,next:next||null};
}
export async function loadPickerPage(read,plan,position={batch:0,cursor:null,legacy:0}){
 if(!plan.batches[position.batch])return {rows:[],next:null};
 const query=plan.batches[position.batch];
 const result=position.legacy?await read(query,plan.sort,TRACK_PICKER_PAGE_SIZE,position.legacy,TRACK_PICKER_FIELDS):
  await read(query,{sort:plan.sort,limit:TRACK_PICKER_PAGE_SIZE,fields:TRACK_PICKER_FIELDS,...(position.cursor?{cursor:position.cursor}:{})});
 return nextPickerPage(plan,result,position);
}
