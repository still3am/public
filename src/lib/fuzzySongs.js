import Fuse from 'fuse.js';
import {normalizeSearch,fuzzyTokenDistance} from './searchMatching.js';
const indexes=new WeakMap();
function search(records,query,kind,limit){
 const text=normalizeSearch(query);if(!Array.isArray(records)||text.length<3||text.length>200)return [];
 let kinds=indexes.get(records);if(!kinds){kinds=new Map();indexes.set(records,kinds);}
 let index=kinds.get(kind);
 const fields=record=>kind==='artist'?[record.name,...(Array.isArray(record.aliases)?record.aliases:[])]:[record.title,record.artist];
 if(!index){index=new Fuse(records,{keys:kind==='artist'?['name','aliases']:['title','artist'],threshold:.4,ignoreLocation:true,ignoreDiacritics:true,minMatchCharLength:2,includeScore:true});kinds.set(kind,index);}
 const tokens=[...new Set(text.split(' '))];
 const seed=[...tokens].filter(t=>t.length>=3).sort((a,b)=>b.length-a.length)[0];if(!seed)return [];
 return index.search(seed,{limit:records.length}).map(hit=>{
   const words=normalizeSearch(fields(hit.item).filter(Boolean).join(' ')).split(' ');
   let cost=0;
   for(const token of tokens){
    const distances=words.map(word=>word===token?0:word.startsWith(token)?.2:token.length>=4?fuzzyTokenDistance(word,token):99);
    const best=Math.min(...distances);if(best>(token.length>=7?2:token.length>=4?1:.2))return null;cost+=best;
   }
   return {item:hit.item,cost,score:hit.score||0};
 }).filter(Boolean).sort((a,b)=>a.cost-b.cost||a.score-b.score).slice(0,Math.max(1,limit)).map(hit=>hit.item);
}
export const fuzzySongs=(catalog,query,limit=40)=>search(catalog,query,'song',limit);
export const fuzzyArtists=(artists,query,limit=20)=>search(artists,query,'artist',limit);
