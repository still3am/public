import {canUploadMusic} from '../src/lib/creatorAccess.js';
globalThis.__canUploadMusic=canUploadMusic;
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import * as React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import postcss from "postcss";
globalThis.__React=React;
const source=p=>fs.readFileSync(p,"utf8");
const load=async(path,stubs)=>{
 const code=ts.transpileModule(stubs+"\n"+source(path).replace(/^import[^;]+;/gm,""),{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
 return import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
};
let effects=[],events={},navigations=[],focused=0;
globalThis.__effects=effects;globalThis.__nav=path=>navigations.push(path);
globalThis.__pathname="/";
globalThis.window={matchMedia:()=>({matches:true}),history:{state:{idx:0}},addEventListener:(name,fn)=>events[name]=fn,removeEventListener(){}};
globalThis.document={querySelector:()=>({focus(){focused++;}}),querySelectorAll:()=>globalThis.__dialogs||[]};
globalThis.requestAnimationFrame=fn=>fn();
globalThis.MutationObserver=class{observe(){}disconnect(){}};
const common=`const React=globalThis.__React;const Link=({children,to,...props})=>React.createElement("a",{href:to,...props},children);const useAuth=()=>({user:globalThis.__user});`;
const header=await load("src/components/DesktopHeader.jsx",common+`
const useLocation=()=>({pathname:globalThis.__pathname}),useNavigate=()=>globalThis.__nav;
const useCallback=fn=>fn,useEffect=fn=>globalThis.__effects.push(fn);
const ChevronLeft=()=>null,Search=ChevronLeft,ArrowUpRight=ChevronLeft;
`);
for(const path of [...source("src/App.jsx").matchAll(/<Route path="([^"]+)"/g)].map(m=>m[1])){
 if(["*","/oauth-consent","/login","/register","/forgot-password","/reset-password"].includes(path))continue;
 if(path==="/updates/:personId"){assert.match(source("src/App.jsx"),/function LegacyUpdatesRoute\(\)\{[\s\S]*?<Navigate replace to=\{'\/moments\?/);continue;}
 if(path==="/artist-dashboard"){assert.match(source("src/App.jsx"),/<Route path="\/artist-dashboard" element=\{<Navigate replace to="\/my-uploads"/);continue;}
 const key=path.split("/")[1];assert.ok(header.DESKTOP_PAGES[key],"desktop context covers "+path);
 globalThis.__pathname=path.replace(":id","example").replace(":code","test");
 const html=renderToStaticMarkup(React.createElement(header.default));
 assert.equal(html,"","builder-removed toolbar stays removed; keyboard shortcut remains active");
}
effects.at(-1)();
let prevented=false;events.keydown({metaKey:false,ctrlKey:true,key:"k",preventDefault(){prevented=true;}});
assert.ok(prevented);assert.equal(navigations.at(-1),"/search");assert.equal(focused,1);
globalThis.__dialogs=[{getClientRects:()=>[{}]}];prevented=false;events.keydown({metaKey:true,ctrlKey:false,key:"k",preventDefault(){prevented=true;}});assert.equal(prevented,false,"search shortcut must not navigate behind an open dialog");globalThis.__dialogs=[];
window.matchMedia=()=>({matches:false});prevented=false;events.keydown({metaKey:true,ctrlKey:false,key:"k",preventDefault(){prevented=true;}});assert.equal(prevented,false,"desktop shortcut leaves mobile untouched");
const sidebar=await load("src/components/Sidebar.jsx",common+`
const {useState,useRef,useEffect}=React;const canUploadMusic=globalThis.__canUploadMusic;
const NavLink=({children,to,className,end,...props})=>React.createElement("a",{href:to,className:typeof className==="function"?className({isActive:to===globalThis.__pathname}):className,...props},children);
const useMyPlaylists=()=>({playlists:[{id:"mine",name:"Late nights"}]}),useSidebarCollapsed=()=>({collapsed:!!globalThis.__collapsed,toggle(){}}),useUnreadCount=()=>3;
const useRailDock=()=>({"data-docked":"left","data-edge":"left"}),usePlaylistShortcuts=lists=>lists?lists.map(p=>["/playlist/"+p.id,p.name,()=>null]):[];
const validPins=(saved,links)=>links.slice(0,4).map(row=>row[0]),useMenuHold=()=>({}),MenuDots=()=>null,NavigationSettings=()=>null;
const Popover=({children})=>React.createElement(React.Fragment,null,children),PopoverTrigger=Popover,PopoverContent=Popover,SlidersHorizontal=()=>null;
const Avatar=()=>null,Logo=()=>null,ThemeToggle=()=>null,publicMonogram="/public-monogram.svg",publicWordmark="/public-wordmark.svg";
const Home=()=>null,GalleryVerticalEnd=Home,Clapperboard=Home,Search=Home,TrendingUp=Home,Clock=Home,LibraryIcon=Home,Disc3=Home,Upload=Home,Bell=Home,ChevronsLeft=Home,ChevronsRight=Home,ListMusic=Home,CloudOff=Home,FolderOpen=Home,BarChart3=Home,Shield=Home,Lightbulb=Home,LifeBuoy=Home,Music2=Home,MessageCircle=Home;
`);
globalThis.__user=null;
let html=renderToStaticMarkup(React.createElement(sidebar.default));
assert.match(html,/Help &amp; support/);assert.match(html,/href="\/login"/);assert.doesNotMatch(html,/href="\/admin"|href="\/playlist\/mine"/);
globalThis.__user={id:"u",display_name:"Listener",is_artist:true,role:"admin"};
html=renderToStaticMarkup(React.createElement(sidebar.default));
for(const href of ["/library","/downloads","/admin","/my-uploads","/playlist/mine"])assert.ok(html.includes('href="'+href+'"'));
globalThis.__collapsed=true;assert.match(renderToStaticMarkup(React.createElement(sidebar.default)),/data-collapsed="true"/);
let shelfState={overflow:false,start:true,end:false,index:0,count:0},moved,scrollListener,shelfRefIndex=0,shelfStateIndex=0;
globalThis.getComputedStyle=()=>({scrollPaddingLeft:"0px"});globalThis.cancelAnimationFrame=()=>{};
globalThis.__shelf={current:{scrollWidth:1200,clientWidth:400,scrollLeft:0,children:[],getBoundingClientRect:()=>({left:0}),addEventListener:(name,fn)=>{if(name==="scroll")scrollListener=fn;},removeEventListener(){},scrollBy:value=>moved=value,scrollTo:value=>moved=value}};
globalThis.__setShelf=value=>shelfState=typeof value==="function"?value(shelfState):value;
globalThis.__getShelf=()=>shelfState;globalThis.__effects=[];
const shelfRefs=[globalThis.__shelf,{current:[]},{current:null},{current:null},{current:null},{current:0}];
globalThis.__shelfRef=()=>shelfRefs[shelfRefIndex++];globalThis.__shelfState=()=>shelfStateIndex++===0?[false,()=>{}]:[globalThis.__getShelf(),globalThis.__setShelf];
const shelf=await load("src/components/ScrollShelf.jsx",`
const React=globalThis.__React,useRef=()=>globalThis.__shelfRef(),useState=()=>globalThis.__shelfState(),useEffect=fn=>globalThis.__effects.push(fn),ChevronLeft=()=>null,ChevronRight=ChevronLeft;
`);
const renderShelf=()=>{shelfRefIndex=0;shelfStateIndex=0;return shelf.default({children:"Music",label:"Mixes"});};renderShelf();const shelfCleanup=globalThis.__effects[0]();
let tree=renderShelf();
assert.equal(tree.props.children[0].props.hidden,false);assert.equal(tree.props.children[0].props.children[0].props.disabled,true);
window.matchMedia=()=>({matches:false});tree.props.children[0].props.children[1].props.onClick();assert.deepEqual(moved,{left:340,behavior:"smooth"});
tree.props.children[0].props.children[1].props.onClick();assert.deepEqual(moved,{left:680,behavior:"smooth"},"rapid wide-shelf clicks advance from the pending offset");
tree.props.children[0].props.children[1].props.onClick();assert.deepEqual(moved,{left:800,behavior:"smooth"},"rapid repeat clamps to the real end");
const region=tree.props.children[1],target={};let handled=false;region.props.onKeyDown({key:"End",target,currentTarget:target,preventDefault(){handled=true;}});assert.ok(handled);assert.deepEqual(moved,{left:800,behavior:"smooth"});
handled=false;region.props.onKeyDown({key:"ArrowRight",target:{},currentTarget:target,preventDefault(){handled=true;}});assert.equal(handled,false,"song button arrow keys are not intercepted");
globalThis.__shelf.current.scrollLeft=800;scrollListener();tree=renderShelf();assert.equal(tree.props.children[0].props.children[1].props.disabled,true);
window.matchMedia=()=>({matches:true});tree.props.children[0].props.children[0].props.onClick();assert.equal(moved.behavior,"auto");
globalThis.__shelf.current.scrollWidth=400;events.resize();assert.equal(renderShelf().props.children[0].props.hidden,true);shelfCleanup();
// Exact-page navigation uses the actual card geometry, including rail padding.
const pageEvents={};let pageState={overflow:false,start:true,end:false,index:0,count:0},pageMove,refIndex=0,stateIndex=0;
const pageRail={scrollWidth:960,clientWidth:320,scrollLeft:0,getBoundingClientRect:()=>({left:100}),
 children:[0,1,2].map(i=>({getBoundingClientRect:()=>({left:120+i*320-pageRail.scrollLeft})})),
 addEventListener:(name,fn)=>pageEvents[name]=fn,removeEventListener(){},scrollTo:options=>pageMove=options};
globalThis.__pageRefs=[{current:pageRail},{current:[]},{current:null},{current:null},{current:null},{current:0}];
globalThis.__pageRef=()=>globalThis.__pageRefs[refIndex++];
globalThis.__pageState=()=>pageState;
globalThis.__setPage=fn=>pageState=typeof fn==="function"?fn(pageState):fn;
globalThis.__pageHookState=()=>stateIndex++===0?[false,()=>{}]:[globalThis.__pageState(),globalThis.__setPage];
globalThis.getComputedStyle=()=>({scrollPaddingLeft:"20px"});
globalThis.cancelAnimationFrame=()=>{};
const pages=await load("src/components/ScrollShelf.jsx", `
const React=globalThis.__React,useRef=()=>globalThis.__pageRef(),useState=()=>globalThis.__pageHookState(),useEffect=fn=>globalThis.__effects.push(fn),ChevronLeft=()=>null,ChevronRight=ChevronLeft;
`);
const renderPages=()=>{refIndex=0;stateIndex=0;return pages.default({paged:true,children:"Cards",label:"People"});};
globalThis.__effects=[];renderPages();const cleanup=globalThis.__effects[0]();
window.matchMedia=()=>({matches:false});
let pageTree=renderPages();
pageTree.props.children[2].props.children[2].props.onClick();
assert.deepEqual(pageMove,{left:320,behavior:"smooth"},"next page lands exactly on the next card");
pageTree.props.children[2].props.children[2].props.onClick();
assert.equal(pageMove.left,640,"rapid next clicks preserve the requested destination");
pageRail.scrollLeft=640;pageEvents.scroll();pageTree=renderPages();
assert.equal(pageTree.props.children[2].props.children[2].props.disabled,true,"last card disables next");
window.matchMedia=()=>({matches:true});
pageTree.props.children[2].props.children[1].props.children[0].props.onClick();
assert.deepEqual(pageMove,{left:0,behavior:"auto"},"page dots honor reduced motion");
cleanup();
const css=postcss.parse(source("src/desktop.css"));
const hero=/^\.public-app \.artwork-content (?:\.page-surface )?\.track-page\.track-editorial\.track-artist-layout(?: |$)/;
for(const node of css.nodes){
 if(node.type==="comment")continue;
 if(node.type==="rule"){
  if(node.selector!==".desktop-header,.desktop-shelf-controls")assert.ok(node.selectors.every(selector=>hero.test(selector)),"shared overrides stay scoped to track artwork");
  continue;
 }
 assert.equal(node.name,"media");
 if(node.params==="(max-width:767px)")node.walkRules(rule=>assert.ok(rule.selectors.every(selector=>hero.test(selector))));
 else assert.match(node.params,/min-width:768px|min-width:1024px|min-width:1280px|min-width:1440px/);
}
console.log("PASS all desktop route contexts, keyboard search, mobile shortcut isolation, role-aware navigation, shelf boundaries/reduced motion, and desktop-only CSS scope");
