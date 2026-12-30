import fs from 'node:fs';import assert from 'node:assert/strict';
import {commitAudioHandoff,transitionDuration} from '../src/lib/audioHandoff.js';
let passed=0;const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
await check('handoff commits only after playback succeeds',async()=>{let finish,commit=false;const promise=commitAudioHandoff({play:()=>new Promise(r=>finish=r)},()=>true,()=>commit=true);assert.equal(commit,false);finish();assert.equal(await promise,true);assert.equal(commit,true);});
await check('rejected playback never promotes incoming track',async()=>{let commit=false;assert.equal(await commitAudioHandoff({play:async()=>{throw Error('Blocked');}},()=>true,()=>commit=true),false);assert.equal(commit,false);});
await check('cancelled asynchronous handoff never commits',async()=>{let finish,current=true,commit=false;const p=commitAudioHandoff({play:()=>new Promise(r=>finish=r)},()=>current,()=>commit=true);current=false;finish();assert.equal(await p,false);assert.equal(commit,false);});
await check('stalled playback times out without committing',async()=>{let commit=false;assert.equal(await commitAudioHandoff({play:()=>new Promise(()=>{})},()=>true,()=>commit=true,10),false);assert.equal(commit,false);});
await check('short incoming clip limits crossfade length',async()=>assert.equal(transitionDuration(12,12,4),2));
await check('playback speed adjusts time remaining',async()=>assert.equal(transitionDuration(12,8,100,2),4));
await check('finished track cannot begin a fade',async()=>assert.equal(transitionDuration(4,0,100),0));
const values=new Map();let quota=false;globalThis.localStorage={getItem:k=>values.get(k)||null,setItem:(k,v)=>{if(quota)throw Error('Quota');values.set(k,v);}};globalThis.CustomEvent=class{constructor(type,init){this.type=type;this.detail=init.detail;}};let changedEvents=0;const listeners={};globalThis.window={addEventListener:(name,fn)=>{listeners[name]=fn;},dispatchEvent:e=>{if(e.type==='transitions:change')changedEvents++;}};
const prefs=await import('../src/lib/transitions.js');
await check('crossfade starts enabled on a fresh device',async()=>{assert.deepEqual(prefs.getTransitionSettings(),{mode:'crossfade',crossfadeSeconds:4});assert.equal(prefs.isTransitionActive(),true);});
await check('saved gapless choice survives the new default',async()=>{prefs.setTransitionSettings({mode:'gapless'});assert.equal(prefs.isGapless(),true);});
await check('preferences sanitize mode and duration',async()=>{assert.deepEqual(prefs.setTransitionSettings({mode:'invalid',crossfadeSeconds:500}),{mode:'crossfade',crossfadeSeconds:12});assert.equal(prefs.setTransitionSettings({crossfadeSeconds:-1}).crossfadeSeconds,1);});
await check('explicit off choice stays off',async()=>{prefs.setTransitionSettings({mode:'off'});assert.equal(prefs.getTransitionSettings().mode,'off');});
await check('storage failure retains transition choice for session',async()=>{quota=true;prefs.setTransitionSettings({mode:'gapless',crossfadeSeconds:6});assert.equal(prefs.getTransitionSettings().mode,'gapless');quota=false;});
await check('removed AutoMix settings migrate to crossfade',async()=>{prefs.resetTransitionSettings();values.set('public:transitions',JSON.stringify({mode:'automix',crossfadeSeconds:6}));assert.deepEqual(prefs.getTransitionSettings(),{mode:'crossfade',crossfadeSeconds:6});assert.equal(prefs.isTransitionActive(),true);assert.ok(!Object.values(prefs.TRANSITION_MODES).includes('automix'));});
await check('reset restores safe defaults',async()=>assert.deepEqual(prefs.resetTransitionSettings(),{mode:'crossfade',crossfadeSeconds:4}));
await check('OFF retains the last active style across cleared memory and reload',async()=>{
 prefs.setTransitionSettings({mode:'gapless'});prefs.setTransitionSettings({mode:'off',crossfadeSeconds:7});
 listeners['account:cleared']();assert.deepEqual(prefs.getTransitionSettings(),{mode:'off',crossfadeSeconds:7});
 assert.equal(prefs.getPreferredTransitionMode(),'gapless');prefs.setTransitionSettings({mode:prefs.getPreferredTransitionMode()});assert.equal(prefs.isGapless(),true);
});
await check('same selection avoids an engine crossfade cancellation event',async()=>{
 const count=changedEvents;prefs.setTransitionSettings({mode:'gapless',crossfadeSeconds:7});assert.equal(changedEvents,count);
});
await check('invalid stored duration, null and fractions normalize consistently',async()=>{
 values.set('public:transitions',JSON.stringify({mode:'off',crossfadeSeconds:null,preferredMode:'gapless'}));
 assert.equal(prefs.getTransitionSettings().crossfadeSeconds,4);assert.equal(prefs.getPreferredTransitionMode(),'gapless');
 assert.equal(prefs.setTransitionSettings({crossfadeSeconds:6.6}).crossfadeSeconds,7);
 values.set('public:transitions','{bad');assert.deepEqual(prefs.getTransitionSettings(),{mode:'crossfade',crossfadeSeconds:4});
});
globalThis.__playlistSdk={functions:{invoke:async()=>({data:{result:{id:'playlist'}}})}};
const code=fs.readFileSync('src/lib/playlistActions.js','utf8').replace(/^import[^;]+;/gm,'');
const lib=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
await check('reorder preserves hidden song IDs and original input',async()=>{const ids=['a','hidden','b'];assert.deepEqual(lib.movePlaylistTrack(ids,'b',-1),['a','b','hidden']);assert.deepEqual(ids,['a','hidden','b']);});
await check('shuffle retains each song exactly once',async()=>{const tracks=[{id:'a'},{id:'b'},{id:'c'}],s=lib.shufflePlaylist(tracks,()=>0);assert.deepEqual(s.map(t=>t.id).sort(),['a','b','c']);assert.notDeepEqual(s,tracks);assert.deepEqual(tracks.map(t=>t.id),['a','b','c']);});
console.log(JSON.stringify({passed,environment:'isolated audio promises, preferences and playlist helpers'}));