import {NOVA_ROUTE_LABELS} from "./novaAssist.js";
const ROUTES=Object.freeze({"home":"/","search":"/search","discover":"/search","moments":"/moments","notes":"/moments","library":"/library","my library":"/library","downloads":"/downloads","profile":"/profile","my profile":"/profile","my account":"/profile","account":"/profile","recent":"/recent","recently added":"/recent","new music":"/recent","popular":"/top","top charts":"/top","records":"/records","music requests":"/music-requests","suggestions":"/suggestions","transitions":"/settings/transitions","support":"/support","my uploads":"/my-uploads","uploads":"/my-uploads","unfinished uploads":"/unfinished-uploads","notifications":"/notifications","admin dashboard":"/admin","admin":"/admin","upload":"/upload"});
export function parseNovaLocal(input){
 const text=String(input||"").trim().toLowerCase().replace(/[?!.]+$/,"").replace(/\s+/g," ");
 if(text.length>110)return null;
 const nav=text.match(/^(?:please )?(?:open|go to|take me to|show me|navigate to) (?:the )?(.+)$/);
 if(nav&&Object.hasOwn(ROUTES,nav[1]))return {kind:"navigate",route:ROUTES[nav[1]]};
 if(/^(where am i|what page am i on|what page is this|can you see my public|can you see my page|can you see where i am)$/.test(text))return {kind:"context"};
 if(/^(what can you do|what can nova do|what can you help me with)$/.test(text))return {kind:"helpLocal"};
 if(/^(how do i upload music|how do i upload a song|how do i add my own music)$/.test(text))return {kind:"helpUpload"};
 if(/^(what does takeover do|what is takeover|how does takeover work|explain takeover)$/.test(text))return {kind:"helpTakeover"};
 if(/^(what do the \+ buttons do|what do the buttons do|what does each button do|explain the \+ menu|help with the \+ menu)$/.test(text))return {kind:"helpMenu"};
 if(/^(turn flow on|enable flow|flow on)$/.test(text))return {kind:"flow",on:true};
 if(/^(turn flow off|disable flow|flow off)$/.test(text))return {kind:"flow",on:false};
 if(/^(start takeover|take over|takeover|let nova take over)$/.test(text))return {kind:"start"};
 if(/^(end takeover|stop takeover|stop taking over|end control)$/.test(text))return {kind:"end"};
 if(/^(refresh messages|check for replies|refresh replies|check replies)$/.test(text))return {kind:"refresh"};
 return null;
}
const PAGE_LABELS={...NOVA_ROUTE_LABELS,"/artist":"Artist","/artists":"Artists","/album":"Album","/albums":"Albums","/track":"Track","/tracks":"Tracks","/genre":"Genre","/genres":"Genres","/playlist":"Playlist","/playlists":"Playlists","/mix":"Mix","/connect":"Connect","/tv":"PUBLIC TV","/settings":"Settings","/flow":"Flow","/lyrics":"Lyrics","/notifications":"Notifications","/my-uploads":"Your uploads","/unfinished-uploads":"Unfinished uploads"};
export function localPageLabel(path){return PAGE_LABELS[path]||"a PUBLIC page";}
const MAX_LOCAL=24;
const key=id=>"public:nova-local:v1:"+id;
export function readNovaLocalHistory(id){
 if(!id)return [];
 try{const value=JSON.parse(sessionStorage.getItem(key(id))||"[]");return Array.isArray(value)?value.filter(x=>x?.local===true&&x.id&&typeof x.body==="string"&&typeof x.replyBody==="string").slice(-MAX_LOCAL):[];}catch{return [];}
}
export function persistNovaLocalHistory(id,turns){if(!id)return;try{sessionStorage.setItem(key(id),JSON.stringify(turns.slice(-MAX_LOCAL)));}catch{}}
export function clearNovaLocalHistory(id){if(!id)return;try{sessionStorage.removeItem(key(id));}catch{}}
export function combineNovaTurns(thread,local){return [...thread,...local].sort((a,b)=>(Date.parse(a.created_date)||0)-(Date.parse(b.created_date)||0));}
export function createNovaLocalTurn(text,replyBody,now=Date.now(),id=crypto.randomUUID()){return {id:"local:"+id,body:text,replyBody,created_date:new Date(now).toISOString(),local:true};}
