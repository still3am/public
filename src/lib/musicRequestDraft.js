const prefix='public:music-request-draft:';
const valid=uid=>typeof uid==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(uid);
const fields={title:200,artist:200,source:2048,artwork:2048};
export function readRequestDraft(uid){
 if(!valid(uid))return {};
 try{const value=JSON.parse(localStorage.getItem(prefix+uid)||'{}');return Object.fromEntries(Object.entries(fields).map(([key,max])=>[key,typeof value?.[key]==='string'?value[key].slice(0,max):'']));}catch{return {};}
}
export function saveRequestDraft(uid,input){
 if(!valid(uid))return false;
 const data=Object.fromEntries(Object.entries(fields).map(([key,max])=>[key,typeof input?.[key]==='string'?input[key].slice(0,max):'']));
 try{if(Object.values(data).some(value=>value.trim()))localStorage.setItem(prefix+uid,JSON.stringify(data));else localStorage.removeItem(prefix+uid);return true;}catch{return false;}
}
export function clearRequestDraft(uid){return saveRequestDraft(uid,{});}
