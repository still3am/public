import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import * as React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import postcss from "postcss";
const source=path=>fs.readFileSync(path,"utf8");
const load=async(path,stubs)=>import("data:text/javascript;base64,"+Buffer.from(ts.transpileModule(stubs+"\n"+source(path).replace(/^import[^;]+;/gm,""),{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText).toString("base64"));
globalThis.__React=React;
globalThis.window={matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),addEventListener(){},removeEventListener(){}};

// 1. One player surface, no second audio element: the same dock serves every edge.
const track={id:"song",title:"Docked song",artist:"Artist",cover_art_url:"cover.jpg"};
globalThis.__player={currentTrack:track,queue:[track,track],currentIndex:0,duration:120,position:30,muted:false,volume:.5,isPlaying:true,togglePlay(){},next(){},prev(){},seek(){},setVolume(){},setMuted(){},clearQueue(){},setSwipeLevel(){},device:null};
const bar=await load("src/components/PlayerBar.jsx",`
const React=globalThis.__React,{useState,useRef,useEffect}=React,usePlayer=()=>globalThis.__player,useToast=()=>({toast(){}}),useSidebarCollapsed=()=>({collapsed:false}),useLocation=()=>({key:"library",pathname:"/library"});
const useOfflineCoverUrl=(id,url)=>url,useCoverUrl=url=>url;
const Play=()=>null,Pause=Play,SkipBack=Play,SkipForward=Play,Volume2=Play,VolumeX=Play,ListMusic=Play,X=Play,Tv=Play;
const OverflowText=({text})=>React.createElement("span",null,text),PureBadge=()=>null;
const FullScreenPlayer=()=>null,QueuePanel=()=>null,TrackOptionsMenu=()=>null,PlaybackSeekSlider=()=>null,PlayerProgressHalo=({position,duration})=>React.createElement("div",{className:"player-dock-mobile-progress",role:"progressbar","data-position":position,"data-duration":duration});
`);
const html=renderToStaticMarkup(React.createElement(bar.default));
assert.equal((html.match(/player-surface/g)||[]).length,1,"exactly one player dock is mounted");
assert.doesNotMatch(html,/<audio/i,"the dock never creates its own audio element");
assert.match(html,/player-dock-mobile-controls/,"compact controls stay in the dock for the bottom edge");
assert.match(html,/player-dock-center/,"the same dock markup also carries the desktop centre");
for(const label of ["Open Now Playing","Pause","Next","Queue","Close player"])assert.ok(html.includes('aria-label="'+label+'"'),label+" stays reachable");
assert.match(html,/aria-label="Volume"/,"volume stays reachable through the dock");

// 2. Bottom dock reuses the mobile capsule presentation, capped and centred.
const dock=postcss.parse(source("src/components/rail-dock.css"));
const bottom=selector=>selector.includes("aside.desktop-sidebar[data-docked=bottom]");
const rules=[];
dock.walkRules(rule=>{if(rule.selectors.some(bottom))rules.push(rule)});
const find=fragment=>{
 const rule=rules.find(node=>node.selectors.some(selector=>selector.includes(fragment)));
 assert.ok(rule,"missing bottom-dock rule for "+fragment);
 const declarations={};
 rule.walkDecls(declaration=>declarations[declaration.prop]=declaration.value);
 return declarations;
};
const surface=find("player-surface.player-dock");
assert.equal(surface.left,"12px");assert.equal(surface.right,"12px","the capsule keeps the mobile side inset");
assert.match(surface["max-width"],/^min\(520px,calc\(100vw - 24px\)\)$/,"the capsule is capped instead of stretching");
assert.equal(surface["margin-inline"],"auto","the capsule is centred above the dock");
assert.match(surface.bottom,/90px/,"the capsule floats clear of the bottom dock");
assert.equal(surface["--pm-player-radius"],"22px","the mobile capsule radius is reused");
const layout=find("player-dock>.player-dock-layout");
assert.equal(layout.display,"flex");assert.equal(layout["min-height"],"64px");assert.equal(layout.padding,"8px 10px","mobile height and padding are reused");
assert.equal(find("player-dock-mobile-progress").display,"block","the mobile perimeter progress is shown");
assert.equal(find("player-dock .player-dock-mobile-controls").display,"flex");
assert.equal(find("player-dock :is(.player-dock-center,.player-dock-tools)").display,"none","desktop-only seek, timestamps, volume and queue tools are condensed away");
assert.equal(find("player-dock .player-dock-button")["min-height"],"44px","compact controls keep 44px tap targets");
assert.equal(find("player-dock .player-dock-art")["flex-basis"],"44px");
assert.equal(find("player-dock .player-dock-pure").display,"none","the mobile dock hides the inline PURE badge");

// 3. Other edges and the phone layout are untouched.
const phone=source("src/components/player-dock.css");
assert.match(phone,/@media\(max-width:767px\)/);
assert.match(phone,/\.player-dock-mobile-controls\{display:none\}/,"desktop keeps the full player outside the bottom dock");
const css=postcss.parse(phone);
const desktop=css.nodes.find(node=>node.type==="atrule"&&node.params==="(min-width:768px)");
const decl=(selector,prop)=>desktop.nodes.find(node=>node.type==="rule"&&node.selector===selector)?.nodes.find(node=>node.prop===prop)?.value;
assert.equal(decl(".public-app .player-surface.player-dock>.player-dock-layout","grid-template-areas"),'"seek seek seek" "meta center tools"',"timeline is above all transport controls");
assert.equal(decl(".player-dock-center","display"),"contents");
assert.equal(decl(".player-dock-seek","grid-area"),"seek");
assert.equal(decl(".player-dock-seek .pm-seek-time","display"),"none","no clipped floating time badge in the dock");
assert.equal(decl(".player-dock-seek .public-playback-seek-times>span:first-child","grid-column"),"1");
assert.equal(decl(".player-dock-seek .public-playback-seek-times>span:last-child","grid-column"),"3");
assert.match(phone,/\.player-dock-seek .public-playback-seek-control>input\{height:44px!important\}/,"touch timeline has 44px hit area");
assert.doesNotMatch(source("src/components/rail-dock.css"),/\[data-docked=(left|right|top)\][^{]*\.player-surface/,"side and top docks never restyle the player");

// 4. Docking stays gesture-driven and cheap: no polling loops, edge is remembered.
const rail=source("src/components/useRailDock.js");
assert.doesNotMatch(rail,/setInterval/,"the dock never polls");
assert.match(rail,/setRailPosition\(next,\{animate:false\}\)/,"dragging commits the same dock preference as settings");
const position=source("src/lib/railPosition.js");
assert.match(position,/key='rail-edge'/);
assert.match(position,/localStorage\.setItem\(key,value\)/,"the chosen edge persists");
assert.match(rail,/data-docked/);
assert.match(rail,/if\(!frame\)frame=requestAnimationFrame\(\(\)=>render\(\)\)/,"drag moves coalesce into one pending frame");
console.log("PASS bottom dock reuses the mobile capsule, single audio surface, 44px controls, other edges untouched");