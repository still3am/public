import {displaySearch} from "./displaySearch.js";
const key=uid=>"public:search-history:"+(uid||"guest");
const clean=value=>String(value??"").trim().replace(/\s+/g," ").slice(0,100).trim();
const termKey=value=>displaySearch(clean(value));
function normalized(rows){
 const seen=new Set(),result=[];
 for(const value of rows){
  if(typeof value!=="string"||value.length>100)continue;
  const term=clean(value),identity=termKey(term);
  if(term.length<2||!identity||seen.has(identity))continue;
  seen.add(identity);result.push(term);
  if(result.length===8)break;
 }
 return result;
}
export function readSearchHistory(uid){
 try{const rows=JSON.parse(localStorage.getItem(key(uid))||"[]");return Array.isArray(rows)?normalized(rows):[];}catch{return [];}
}
export function rememberSearch(uid,value){
 const term=clean(value);if(term.length<2)return readSearchHistory(uid);
 const rows=normalized([term,...readSearchHistory(uid)]);
 try{localStorage.setItem(key(uid),JSON.stringify(rows));}catch{}return rows;
}
export function clearSearchHistory(uid){try{localStorage.removeItem(key(uid));}catch{}}
export function removeSearch(uid,term){
 const identity=termKey(term),rows=readSearchHistory(uid).filter(value=>termKey(value)!==identity);
 try{localStorage.setItem(key(uid),JSON.stringify(rows));}catch{}
 return rows;
}
