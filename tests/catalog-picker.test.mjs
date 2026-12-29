import {sdkFixtureImports} from "./sdk-source-fixture.mjs";
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import * as React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readAllPages} from '../src/lib/readPages.js';
import {withRecoveredAlbumMetadata} from '../src/lib/recoveredAlbums.js';
const importText=source=>import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const events={};globalThis.window={addEventListener:(key,fn)=>(events[key]??=[]).push(fn)};
const first={id:'own',title:'First song',artist:'Artist',uploader_id:'me',audio_url:'https://example.test/own.mp3'},second={id:'other',title:'Second song',uploader_id:'other',audio_url:'https://example.test/other.mp3'};
let recover=false;
globalThis.__catalogMock={auth:{me:async()=>({id:'me'})},entities:{
 Track:{filter:async(q,opts)=>{if(!recover&&opts.cursor)throw Error('later page unavailable');return recover?{items:[first,second],has_more:false}:{items:[first],has_more:true,next_cursor:'next'};}},
 Block:{filter:async()=>[]}
}};
globalThis.__readAllPages=readAllPages;
globalThis.__recoveredAlbumMetadata=withRecoveredAlbumMetadata;
const catalogSource=fs.readFileSync('src/lib/catalogCache.js','utf8')
 .replace(/import \{ base44, playlistDatabase \}[^;]*;/,'const base44=globalThis.__catalogMock,playlistDatabase=globalThis.__catalogMock;')
 .replace(/import \{ readAllPages \}[^;]*;/,'const readAllPages=globalThis.__readAllPages;')
 .replace(/import recovered[^;]*;/,'const recovered={};')
 .replace(/import \{withRecoveredAlbumMetadata\}[^;]*;/,'const withRecoveredAlbumMetadata=globalThis.__recoveredAlbumMetadata;');
const catalog=await importText(catalogSource);
const realNow=Date.now;let clock=realNow();Date.now=()=>clock;
await assert.rejects(catalog.getPublishedTracks());assert.deepEqual(catalog.peekPublishedTracks(),[first],'a later failed page must not erase songs already loaded');
recover=true;await assert.rejects(catalog.getPublishedTracks(true),/temporarily unavailable/,'cold failure cooldown resists rapid retries');clock+=31000;assert.equal((await catalog.getPublishedTracks(true)).length,2,'retry can complete catalog after the cooldown');Date.now=realNow;
for(const callback of events['account:cleared'])callback();assert.equal(catalog.peekPublishedTracks().length,0,'account change clears partial music');
let states=[],si=0,effects=[],fail=false,recoverCalls=0;
const state=initial=>{const i=si++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return [states[i],value=>states[i]=typeof value==='function'?value(states[i]):value];};
globalThis.__picker={React,state,effect:fn=>effects.push(fn),rows:[first,second],status:()=>fail?'Music could not finish loading.':'',reload:()=>{recoverCalls++;}};
const prelude=`const {React,state:useState,effect:useEffect}=globalThis.__picker;const useRef=v=>({current:v}),useMemo=fn=>fn(),useDeferredValue=v=>v;const useAuth=()=>({user:{id:'me'}}),useSafety=()=>({blocked:new Set()}),useLibrary=()=>({ids:new Set(['other'])});const usePagedTrackPicker=({scope,uid,libraryIds})=>({rows:globalThis.__picker.rows.filter(row=>scope==='own'?row.uploader_id===uid:scope==='library'?libraryIds.has(row.id):true),loading:false,error:globalThis.__picker.status(),hasMore:false,loadMore(){},reload:globalThis.__picker.reload}),useCoverUrl=x=>x;const Check=()=>null,Search=Check,Loader2=Check,Music2=Check,X=Check,Image=()=>null,AutoRecover=()=>null,ArrowRight=Check,Play=Check,Pause=Check;
const useNotePreview=()=>({active:false}),isMomentSoundtrack=()=>false,MOMENT_PREVIEW_SECONDS=30;const Dialog=({children})=>React.createElement('div',null,children),DialogContent=({children,...p})=>React.createElement('section',p,children),DialogHeader=Dialog,DialogTitle=Dialog,DialogDescription=Dialog;`;
const source=fs.readFileSync('src/components/profile/TrackPickerSheet.jsx','utf8').replace(/^import[^;]+;/gm,'');
const js=ts.transpileModule(prelude+source,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const Picker=(await importText(js)).default;
const nodes=(n,test)=>!n||typeof n!=='object'?[]:[...(test(n)?[n]:[]),...React.Children.toArray(n.props?.children).flatMap(c=>nodes(c,test))];
const render=props=>{si=0;effects=[];return Picker({title:'Pick music',onToggle:async()=>{},onClose:()=>{},...props});};
let tree=render();states[1]='own';tree=render();let html=renderToStaticMarkup(tree);assert.match(html,/First song/);assert.doesNotMatch(html,/Second song/,'Uploads finds owned songs without caller supplying tracks');
states=[];globalThis.__picker.rows=[];fail=true;tree=render();html=renderToStaticMarkup(tree);assert.match(html,/Music unavailable/);assert.doesNotMatch(html,/0 songs|No songs here yet/,'connection failures must not look like an empty catalog');
const recovery=nodes(tree,n=>n.props?.scope?.startsWith?.('track-picker:all:'))[0];
assert.ok(recovery,'a failed catalog offers automatic recovery');recovery.props.run();assert.equal(recoverCalls,1);
states=[];globalThis.__picker.rows=[first];fail=false;tree=render({onToggle:async()=>{throw Error('selection failed');}});await nodes(tree,n=>n.type==='button'&&n.props.className.includes('profile-picker-row'))[0].props.onClick();tree=render();assert.match(renderToStaticMarkup(tree),/song could not be selected/);
console.log('PASS partial catalog retention, retry, account reset, automatic Uploads source, truthful load failure, retry control and song selection failure');
// A platform routing restriction may use RLS-protected native reads; a real
// permission denial, missing private audio authorization or support restriction may not.
let status=403,message='Backend functions cannot be accessed from the platform domain. Use the app subdomain instead.',nativeReads=0,privateAudio=false;
globalThis.__rawRead={auth:{me:async()=>null},functions:{invoke:async()=>{throw Object.assign(Error(message),{status,response:{status,data:{message}}});}},entities:{Track:{filter:async()=>{nativeReads++;return [first];},get:async()=>{nativeReads++;return privateAudio?{id:'private'}:{...first,audio_url:'https://media.base44.com/audio.mp3'};}}}};
let clientSource=fs.readFileSync('src/api/base44Client.js','utf8').replace(/^import[^;]+;/gm,'');
const client=(await importText(sdkFixtureImports()+'const recoveredAlbumMetadata={},recoveredAlbumResult=x=>x,withRecoveredAlbumMetadata=x=>x;const AVATAR_PRESETS=[],withPresetAvatar=x=>x,savePresetAvatar=()=>{},createClient=()=>globalThis.__rawRead,appParams={};'+clientSource)).base44;
assert.equal((await client.entities.Track.filter({is_published:true},{limit:2})).length,1);
const reads=nativeReads;message='Forbidden';await assert.rejects(client.entities.Track.filter({}));assert.equal(nativeReads,reads,'real 403 denial cannot fall through');
message='You need to access this app through the support panel first.';await assert.rejects(client.entities.Track.filter({}));assert.equal(nativeReads,reads,'support restriction cannot fall through');
status=402;message='Integration credits exhausted';assert.equal((await client.entities.Track.filter({})).length,1);
privateAudio=true;await assert.rejects(client.entities.Track.get('private'),'private audio still requires gateway authorization');
console.log('PASS permitted native catalog fallback, genuine permission/support denial and private audio protection');