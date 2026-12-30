import assert from "node:assert/strict";
import fs from "node:fs";
const source=fs.readFileSync("src/pages/ResetPassword.jsx","utf8");
const begin=source.indexOf("  const handleSubmit = async"),end=source.indexOf("  if (!resetToken)",begin);let expired,error,loading=false;
const make=(failure,newPassword="new-password",confirmPassword="new-password")=>{
 const vars={base44:{auth:{resetPassword:async()=>{if(failure)throw failure;}}},loading,newPassword,confirmPassword,resetToken:"token",setLoading:value=>loading=value,setError:value=>error=value,setExpired:value=>expired=value,sessionStorage:{removeItem(){}},window:{location:{href:""}}};
 return new Function(...Object.keys(vars),source.slice(begin,end)+";return handleSubmit;")(...Object.values(vars));
};
await make({status:400,message:"Reset token expired"})({preventDefault(){}});assert.equal(expired,true);assert.match(error,/newest email/);assert.equal(loading,false);
expired=false;await make({status:400,message:"Password too short"})({preventDefault(){}});assert.equal(expired,false);assert.match(error,/stronger password/);
await make(null,"one","two")({preventDefault(){}});assert.match(error,/do not match/);
const chartSource=fs.readFileSync("src/pages/TopCharts.jsx","utf8"),start=chartSource.indexOf("  async function load("),finish=chartSource.indexOf("  useEffect",start);
let tracks,positions,failed=false;const catalogFresh=[];const version={current:0};
const chartCode=fs.readFileSync('src/lib/periodCharts.js','utf8').replace(/^import[^;]+;/gm,'').replace(/export /g,'');
const getLoad=(period,response)=>{
 const read=async()=>({['chart_'+period]:response?.rows,['chart_'+period+'_at']:response?.rows ? new Date().toISOString() : undefined});
 const getPeriodChart=new Function('readAppSetting', chartCode+';return getPeriodChart;')(read);
 const env={period,loadVersion:version,setLoading:()=>{},setLoadError:value=>failed=value,
   getTopTracks:async fresh=>{catalogFresh.push(fresh);return [{id:"a"},{id:"b"}];},
   getPeriodChart,user:{role:'user'},TOP_LIMIT:100,setTracks:value=>tracks=value,setPositions:value=>positions=value};
 return new Function(...Object.keys(env),chartSource.slice(start,finish)+";return load;")(...Object.values(env));
};
await getLoad("week",{rows:[{track_id:"b",plays:7},{track_id:"a",plays:2}]})();assert.deepEqual(tracks.map(t=>t.id),["b","a"]);assert.equal(positions.length,2);
await getLoad("all",null)(true);assert.deepEqual(catalogFresh,[false,true]);assert.deepEqual(tracks.map(t=>t.id),["a","b"]);
const previous=tracks;await getLoad("month",{})();assert.equal(failed,true);assert.equal(tracks,previous,"invalid response cannot invent a chart or overwrite a confirmed list");
await getLoad("week",{rows:[null]})();assert.equal(failed,true);assert.equal(tracks,previous);
await getLoad("week",{rows:[]})();assert.equal(failed,false);assert.deepEqual(tracks,[]);
const offline=new Function('readAppSetting',chartCode+';return getPeriodChart;')(async()=>{throw Error('offline')});
await assert.rejects(offline('week'),/offline/);
const clearanceSource=fs.readFileSync("src/hooks/useContentClearance.js","utf8").replace(/^import[^;]+;/gm,"");
const {contentClearance}=await import("data:text/javascript;base64,"+Buffer.from(clearanceSource).toString("base64"));
assert.equal(contentClearance(844,[{width:350,height:72,top:740,bottom:812},{width:350,height:80,top:650,bottom:730}]),218);
assert.equal(contentClearance(844,[{width:0,height:0,top:0,bottom:0}]),24);
// Desktop rail moves without necessarily resizing. Its settled edge must invalidate clearance.
assert.match(clearanceSource,/element\.dataset\.docked==='bottom'/);
assert.match(clearanceSource,/attributeFilter:\['data-docked'\]/);
assert.match(clearanceSource,/dockObserver\?\.disconnect\(\)/);
assert.equal(contentClearance(720,[{width:400,height:64,top:642,bottom:706}]),102,"bottom navigation is accounted for without a player");
assert.equal(contentClearance(720,[{width:400,height:64,top:642,bottom:706},{width:520,height:67,top:563,bottom:630}]),181,"stacked mini-player and navigation both clear page content");
const desktopCss=fs.readFileSync("src/desktop.css","utf8");
assert.match(desktopCss,/padding-bottom:max\(148px,var\(--public-bottom-dock-clearance,0px\),var\(--public-measured-clearance,0px\)\)/);
const railCss=fs.readFileSync("src/components/rail-dock.css","utf8");
assert.match(railCss,/padding-top:calc\(88px \+ env\(safe-area-inset-top,0px\)\)/);
assert.doesNotMatch(railCss,/padding-block:0 var\(--rail-height\)/,"side rail does not introduce phantom bottom whitespace");
const indexCss=fs.readFileSync("src/index.css","utf8");
assert.match(indexCss,/html\{scroll-padding-bottom:var\(--public-measured-clearance,0px\)\}/);
assert.match(indexCss,/\.public-app\.has-player:not\(\.moments-route\).*padding-bottom:max\(calc\(175px/);
// Anchor scroll respects motion settings and cannot run after route teardown.
const scrollSource=fs.readFileSync("src/hooks/useScrollRestore.js","utf8");
assert.match(scrollSource,/prefers-reduced-motion: reduce/);
assert.match(scrollSource,/return \(\) => window.clearTimeout\(timer\)/);
const experience=fs.readFileSync("src/experience.css","utf8");
assert.match(experience,/@media\(any-pointer:coarse\)\{[\s\S]*?\.profile-picker-search[\s\S]*?\.moment-clip-inputs[\s\S]*?font-size:16px!important/);
assert.match(experience,/input:not\(\[type=range\],\[type=file\],\[type=checkbox\],\[type=radio\],\[type=hidden\]\)/);
const fallback=fs.readFileSync("src/lib/PageNotFound.jsx","utf8");assert.match(fallback,/history.state\?\.idx>0/);assert.match(fallback,/to="\/search"/);assert.match(fallback,/to="\/"/);
console.log("PASS expired-link recovery, password feedback, weekly chart ordering, invalid analytics responses, measured navigation/player clearance and safe missing-page navigation");
