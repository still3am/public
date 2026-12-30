import {artistKey,artistReleaseNames} from './artistReleaseModel.js';

const clean=value=>String(value||"").trim().replace(/\s+/g," ");
const exactKey=value=>clean(value).toLowerCase();
export function directoryTrackQuery(uid,ids){
 if(!uid||!Array.isArray(ids)||!ids.length)throw Error("A signed-in library and saved IDs are required");
 return {id:{$in:ids},$or:[{is_published:true,approval_status:"approved"},{uploader_id:uid}]};
}
export function buildArtistDirectory({view,uid,tracks,records=[],followed=[],blocked=new Set()}){
 if(!uid)return [];
 const exact=new Map(),folded=new Map(),canonical=new Map();
 const add=(index,key,row)=>{if(!key)return;const matches=index.get(key)||new Map();matches.set(row.id,row);index.set(key,matches);};
 for(const row of records||[]){
  if(!row?.id||!clean(row.name))continue;
  add(canonical,exactKey(row.name),row);
  for(const name of [row.name,...(Array.isArray(row.aliases)?row.aliases:[])]){add(exact,exactKey(name),row);add(folded,artistKey(name),row);}
 }
 const one=matches=>matches?.size===1?[...matches.values()][0]:null;
 const resolve=name=>one(canonical.get(exactKey(name)))||one(exact.get(exactKey(name)))||one(folded.get(artistKey(name)));
 const identity=name=>{
  const display=clean(name);if(!display)return null;
  const record=resolve(display);return {key:record?"record:"+record.id:"name:"+exactKey(display),display:record?.name||display,record:record||null};
 };
 const result=new Map();
 if(view==="followed"){
  for(const subscription of followed||[]){
   if(subscription.created_by_id!==uid)continue;
   const item=identity(subscription.artist_name);if(!item||result.has(item.key))continue;
   result.set(item.key,{...item,count:tracks===null?null:0,cover:"",coverPlays:-1});
  }
 }
 const seenTracks=new Set();
 for(const t of tracks||[]){
  if(!t?.id||seenTracks.has(t.id)||blocked.has(t.uploader_id))continue;
  const isPublic=t.is_published===true&&t.approval_status==="approved";
  if(!isPublic&&(view==="followed"||t.uploader_id!==uid))continue;
  seenTracks.add(t.id);
  const whole=resolve(t.artist);
  const credits=whole?[t.artist]:artistReleaseNames(t.artist);
  const unique=new Map(credits.map(identity).filter(Boolean).map(item=>[item.key,item]));
  for(const [key,item] of unique){
   if(view==="followed"&&!result.has(key))continue;
   const row=result.get(key)||{...item,count:0,cover:"",coverPlays:-1};
   row.count=(row.count||0)+1;
   const plays=Number(t.play_count)||0;
   if(t.cover_art_url&&(!row.cover||plays>row.coverPlays)){row.cover=t.cover_art_url;row.coverPlays=plays;}
   result.set(key,row);
  }
 }
 return [...result.values()].sort((a,b)=>artistKey(a.display).localeCompare(artistKey(b.display))||a.key.localeCompare(b.key));
}
export function groupArtistDirectory(rows,query){
 const needle=artistKey(query),groups=new Map();
 for(const row of rows){
  if(needle&&![row.display,...(Array.isArray(row.record?.aliases)?row.record.aliases:[])].some(name=>artistKey(name).includes(needle)))continue;
  const char=artistKey(row.display).charAt(0).toUpperCase(),key=/^[A-Z]$/.test(char)?char:"#";
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);
 }
 return [...groups.entries()].sort(([a],[b])=>a==="#"?1:b==="#"?-1:a.localeCompare(b)).map(([key,items])=>({key,items}));
}
export function pickDirectoryLetter(letters,clientY,top,height){
 if(!letters.length||![clientY,top,height].every(Number.isFinite)||height<=0)return null;
 return letters[Math.min(letters.length-1,Math.max(0,Math.floor((clientY-top)*letters.length/height)))];
}
