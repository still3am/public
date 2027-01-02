import './brand-fixture.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import * as React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {publicSubmitBlockers} from '../src/lib/publicSubmit.js';

globalThis.pageUxReact=React;
globalThis.pageUxState=[];
globalThis.pageUxCalls=[];
globalThis.pageUxPlayer={};
globalThis.pageUxCache={};
globalThis.pageUxBlockers=publicSubmitBlockers;
const load=async(path,stubs)=>import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(stubs+'\n'+fs.readFileSync(path,'utf8').replace(/^import[^;]+;/gm,''),{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText).toString('base64'));
const core=`
const React=globalThis.pageUxReact;
const useState=init=>{const item=globalThis.pageUxState.shift();return [item?.value??(typeof init==='function'?init():init),()=>{}]};
const useRef=value=>({current:value}),useEffect=()=>{},useMemo=fn=>fn(),useCallback=fn=>fn;
const useAuth=()=>({user:{id:'member',role:'user'},authChecked:true}),useUnpublishedSync=()=>{},useSafety=()=>({blocked:new Set()});
const usePublicCollection=scope=>{const positions=JSON.parse(scope).length===5?globalThis.pageUxState.shift()?.value:[];return {positions:positions||[],tracks:globalThis.pageUxState.shift()?.value||[],error:globalThis.pageUxState.shift()?.value??false,loading:globalThis.pageUxState.shift()?.value??true,reload:()=>{}}};
const PullToRefresh=({children})=>React.createElement('div',null,children),DiscoveryReturn=()=>null;
const CollectionSpotlight=({title})=>React.createElement('h1',null,title);
const ContentRows=({label})=>React.createElement('p',{role:'status'},label),ContentCards=ContentRows;
const LoadError=()=>React.createElement('p',{role:'alert'},'Unavailable');
const EmptyState=({title,description})=>React.createElement('p',null,title,description);
const IncrementalList=({items,renderItem})=>React.createElement('div',null,items.map(renderItem));
const TrackRow=()=>null,TrackCard=TrackRow,Music=TrackRow;
`;
const charts=await load('src/pages/TopCharts.jsx',core);
const recent=await load('src/pages/RecentlyAdded.jsx',core);
function render(Component,values){globalThis.pageUxState=values.map(value=>({value}));return renderToStaticMarkup(React.createElement(Component))}
const chartLoading=render(charts.default,['week',false,[],[],false,true]);
assert.match(chartLoading,/Top Charts/);assert.match(chartLoading,/Last 7 days/);assert.match(chartLoading,/Loading chart rankings/);assert.doesNotMatch(chartLoading,/No recorded plays/);
const chartError=render(charts.default,['week',false,[],[],true,false]);assert.match(chartError,/Top Charts/);assert.match(chartError,/Unavailable/);assert.doesNotMatch(chartError,/No recorded plays/);
const chartEmpty=render(charts.default,['week',false,[],[],false,false]);assert.match(chartEmpty,/No recorded plays/);
const recentLoading=render(recent.default,[[],false,true]);assert.match(recentLoading,/Recently Added/);assert.match(recentLoading,/Loading recent releases/);assert.doesNotMatch(recentLoading,/No tracks yet/);
const recentError=render(recent.default,[[],true,false]);assert.match(recentError,/Recently Added/);assert.match(recentError,/Unavailable/);assert.doesNotMatch(recentError,/No tracks yet/);
assert.match(render(recent.default,[[],false,false]),/No tracks yet/);
const css=fs.readFileSync('src/components/browse-surfaces.css','utf8');
assert.match(css,/\.view-switch button\[aria-pressed=true\]\{[\s\S]*?background:/);
assert.match(css,/\.view-switch button\{min-height:44px/);
assert.match(css,/\.view-switch\{justify-content:flex-start/);
const uploads=fs.readFileSync('src/pages/MyUploads.jsx','utf8');
assert.match(uploads,/unfinished\?uploads\.filter\(t=>!t\.is_published&&publicSubmitBlockers\(t\)\.length>0\)/);
assert.match(fs.readFileSync('src/pages/UnfinishedUploads.jsx','utf8'),/<MyUploads unfinished\/>/);
const tracks=[{id:'complete',artist:'Artist',genre:'Pop',cover_art_url:'cover'},{id:'private',artist:'Artist',genre:'Pop'},{id:'public',is_published:true}];
assert.deepEqual(tracks.filter(t=>!t.is_published&&publicSubmitBlockers(t).length>0).map(t=>t.id),['private']);
const download=fs.readFileSync('src/pages/Downloads.jsx','utf8');
assert.match(download,/playlistQueueMatches\(view,p\.queue\)/);
assert.match(download,/if \(!shuffle && activeQueue\)/);
assert.match(download,/songs?"?\s*on this device|song"\s*:\s*"songs"\} on this device/);
assert.doesNotMatch(fs.readFileSync('src/components/moments/moment-editor-panels.css','utf8'),/--source-art/,'rejected decorative tile treatment must not return');
console.log('PASS stable chart and recent page loading/error/empty states, accessible selected filters, offline queue guard, unfinished upload scope and restored compact Moment cards');

const skeleton=await load('src/components/ContentSkeleton.jsx',`const React=globalThis.pageUxReact;const Link=({to,children,...props})=>React.createElement("a",{href:to,...props},children);`);
const releaseMarkup=renderToStaticMarkup(React.createElement(skeleton.ReleaseLoading,{label:"Loading album",backTo:"/search",backLabel:"Search"}));
assert.match(releaseMarkup,/aria-busy="true"/);assert.match(releaseMarkup,/Loading album/);assert.match(releaseMarkup,/href="\/search"/);
assert.doesNotMatch(releaseMarkup,/animate-spin/);
for(const page of ['TrackDetail','AlbumDetail','PersonalMix','PlaylistDetail','PublicRecords','Profile']){
 assert.match(fs.readFileSync('src/pages/'+page+'.jsx','utf8'),/<ReleaseLoading label=/);
}
