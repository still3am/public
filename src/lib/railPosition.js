const key='rail-edge';
const changed='public:rail-position';
export const RAIL_EDGES=Object.freeze(['left','right','top','bottom']);
let temporary=null;
export function normalizeRailPosition(value){return RAIL_EDGES.includes(value)?value:'left'}
export function readRailPosition(){
 if(temporary!==null)return temporary;
 if(typeof window==='undefined')return 'left';
 try{return normalizeRailPosition(window.localStorage.getItem(key))}catch{return 'left'}
}
export function setRailPosition(value,{animate=true}={}){
 if(!RAIL_EDGES.includes(value)||typeof window==='undefined')return false;
 if(readRailPosition()===value)return true;
 if(animate)window.dispatchEvent(new Event('public:rail-position-will-change'));
 let saved=true;
 try{window.localStorage.setItem(key,value);temporary=null}catch{temporary=value;saved=false}
 window.dispatchEvent(new Event(changed));
 return saved;
}
export function subscribeRailPosition(refresh){
 if(typeof window==='undefined')return ()=>{};
 const storage=event=>{if(event.key===key||event.key===null){temporary=null;refresh()}};
 window.addEventListener(changed,refresh);
 window.addEventListener('storage',storage);
 return ()=>{window.removeEventListener(changed,refresh);window.removeEventListener('storage',storage)};
}