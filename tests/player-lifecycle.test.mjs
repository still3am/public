import {protectPlaybackRate} from '../src/lib/audioHandoff.js';
import {withReadTimeout} from '../src/lib/readTimeout.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const source=fs.readFileSync('src/context/PlayerContext.jsx','utf8');
const ast=ts.createSourceFile('player.jsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JSX);
function callback(name,environment){
 let expression;
 const visit=node=>{if(ts.isVariableDeclaration(node)&&node.name.getText(ast)===name)expression=node.initializer.arguments[0].getText(ast);ts.forEachChild(node,visit);};visit(ast);
 assert.ok(expression,'actual '+name+' callback exists');
 return new Function(...Object.keys(environment),'return ('+expression+');')(...Object.values(environment));
}
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function fixture(){
 const calls=[],state={},audio={src:'old',pause(){calls.push('pause');},removeAttribute(){this.src='';},load(){calls.push('load');},play(){calls.push('play');return Promise.resolve();}};
 const ref=current=>({current});
 const env={nativeAudio:ref(false),protectPlaybackRate,requestedRate:ref(1),setAutoplayLoading:v=>state.autoplayLoading=v,recommendationRef:ref(null),autoEnabled:ref(true),externalPlaybackRef:ref(null),withReadTimeout:read=>read,cancelNotePreviewRef:ref(()=>false),loadTokenRef:ref(0),cancelCrossfade:()=>calls.push('cancel'),queueRef:ref([{id:'song'}]),currentIndexRef:ref(0),
 pendingSeekRef:ref(null),autoPlayOnLoadRef:ref(true),els:()=>[audio],blobUrlRefs:[ref(null)],sideLoadedIdRef:[ref('old')],sideReadyRef:[ref(true)],
 sleepTimerRef:ref(null),clearTimeout:()=>calls.push('clearTimer'),URL:{revokeObjectURL:url=>calls.push('revoke:'+url)},
 setQueue:v=>state.queue=v,setCurrentIndex:v=>state.index=v,setIsPlaying:v=>state.playing=v,setPosition:v=>state.position=v,setDuration:v=>state.duration=v,setDismissed:v=>state.dismissed=v,setSleepTimerEndsAt:v=>state.sleep=v,
 activeIdxRef:ref(0),mirrorPlayback:()=>{},graphNeeded:()=>false,ensureGraph:()=>{},audioCtxRef:ref(null),setGainImmediate:()=>{},configurePlaybackSession:()=>{},
 window:{dispatchEvent:()=>calls.push('error')},CustomEvent:class{},user:null};
 env.stopPlayback=callback('stopPlayback',env);
 return {env,calls,state,audio};
}
{
 const {env,calls,state}=fixture(),pending=deferred();env.resolveUrl=()=>pending.promise;
 const load=callback('loadOnActive',env),clear=callback('clearQueue',env);
 const request=load({id:'song'});clear();pending.resolve('https://test/song');await request;
 assert.equal(calls.includes('play'),false);assert.equal(env.queueRef.current.length,0);assert.equal(state.playing,false);assert.equal(state.dismissed,true);
 console.log('PASS dismissing the player cancels a pending source before playback');
}
{
 const {env,state,audio}=fixture(),first=deferred(),second=deferred();let count=0;
 env.resolveUrl=async track=>track.id;audio.play=()=>++count===1?first.promise:second.promise;
 const load=callback('loadOnActive',env);
 await load({id:'first'});await load({id:'second'});second.resolve();await Promise.resolve();assert.equal(state.playing,true);
 first.reject(Error('old play rejected'));await Promise.resolve();await Promise.resolve();assert.equal(state.playing,true);
 console.log('PASS stale play rejection cannot pause a newer successful song');
}
{
 const {env,calls,state}=fixture(),pending=deferred();let timer;
 env.resolveUrl=()=>pending.promise;env.setTimeout=fn=>{timer=fn;return 10;};
 const load=callback('loadOnActive',env),sleep=callback('setSleepTimer',env);
 const request=load({id:'song'});sleep(5);timer();pending.resolve('https://test/song');await request;
 assert.equal(calls.includes('play'),false);assert.equal(state.playing,false);assert.equal(state.sleep,null);
 console.log('PASS sleep timer cancels pending loads instead of restarting audio');
}
{
 const {env,calls}=fixture();env.blobUrlRefs[0].current='blob:old';env.sleepTimerRef.current=12;
 env.stopPlayback();
 assert.ok(calls.includes('revoke:blob:old'));assert.ok(calls.includes('clearTimer'));
 assert.equal(env.blobUrlRefs[0].current,null);assert.equal(env.sideReadyRef[0].current,false);assert.equal(env.sleepTimerRef.current,null);
 console.log('PASS playback cleanup releases artwork/audio URLs and sleep state');
}
{
 const {env}=fixture(),pending=deferred(),blocked=new Set();
 env.blockedRef={current:blocked};env.offlineAccountRef={current:'owner'};env.getRecord=()=>pending.promise;
 env.navigator={onLine:true};
 const resolve=callback('resolveUrl',env);
 const request=resolve({id:'song',uploader_id:'uploader',audio_url:'https://test/song'},0);
 blocked.add('uploader');pending.resolve(null);
 await assert.rejects(request,/replaced/);assert.equal(env.sideLoadedIdRef[0].current,'old');
 console.log('PASS blocking an uploader cancels a source lookup already in flight');
}
{
 const {env,state}=fixture(),pending=deferred();
 env.getUserMusicPreferences=async()=>({});env.preparedRadio={current:null};env.setAutoplayLoading=()=>{};env.recommendationRef={current:null};env.autoEnabled={current:true};env.autoQueueLoadingRef={current:false};env.offlineAccountRef={current:'owner'};
 env.getUserGenres=async()=>[];env.buildAutoQueue=()=>pending.promise;
 const extend=callback('extendWithGenreRadio',env),request=extend({id:'song'});
 await Promise.resolve();await Promise.resolve();env.stopPlayback();
 pending.resolve([{id:'next'}]);assert.equal(await request,false);assert.deepEqual(state.queue,[]);
 console.log('PASS canceled recommendations cannot rebuild a dismissed queue');
}
{
 const {env,state}=fixture(),pending=deferred();env.offlineAccountRef={current:'owner'};
 env.getOfflineQueue=()=>pending.promise;env.currentTrack={id:'old'};env.countedRef={current:new Set()};env.loadOnActive=()=>{throw Error('Stale offline playback');};
 const advance=callback('advanceOffline',env),request=advance();
 env.stopPlayback();env.offlineAccountRef.current='new-owner';
 pending.resolve([{id:'cached'}]);await request;assert.deepEqual(state.queue,[]);
 console.log('PASS delayed offline advance cannot restart playback after account switching');
}
// Execute the actual offline-artwork hook with controlled async storage reads.
let state,scheduled,cleanup,previousDeps,uid='first-user',pending=new Map(),revoked=[];
const hooks={
 withReadTimeout,
 Image:class{set src(value){queueMicrotask(()=>this.onload?.());}},
 useAuth:()=>({user:{id:uid}}),
 useState:initial=>{state??=typeof initial==='function'?initial():initial;return [state,value=>{state=value;}];},
 useEffect:(fn,deps)=>{if(!previousDeps||deps.some((v,i)=>v!==previousDeps[i])){scheduled=fn;previousDeps=deps;}},
 getRecord:(id,owner)=>{const item=deferred();pending.set(owner+':'+id,item);return item.promise;},
 URL:{createObjectURL:blob=>'blob:'+blob.id,revokeObjectURL:value=>revoked.push(value)}
};
globalThis.__coverLifecycle=hooks;
const hookSource=fs.readFileSync('src/hooks/useOfflineCoverUrl.js','utf8').replace(/^import[^;]+;/gm,'');
const {useOfflineCoverUrl}=await import('data:text/javascript;base64,'+Buffer.from('const {useAuth,useState,useEffect,getRecord,URL,Image,withReadTimeout}=globalThis.__coverLifecycle;\n'+hookSource).toString('base64'));
const runEffects=()=>{if(scheduled){cleanup?.();const fn=scheduled;scheduled=null;cleanup=fn();}};
assert.equal(useOfflineCoverUrl('one','one.jpg'),'one.jpg');runEffects();
pending.get('first-user:one').resolve({_coverBlob:{id:'one',size:12}});await new Promise(resolve=>setImmediate(resolve));
assert.equal(useOfflineCoverUrl('one','one.jpg'),'blob:one');
assert.equal(useOfflineCoverUrl('two','two.jpg'),'two.jpg','new track never renders old artwork');runEffects();
uid='second-user';
assert.equal(useOfflineCoverUrl('two','second.jpg'),'second.jpg','account switch never renders previous account artwork');runEffects();
pending.get('first-user:two').resolve({_coverBlob:{id:'stale'}});await new Promise(resolve=>setImmediate(resolve));
assert.equal(useOfflineCoverUrl('two','second.jpg'),'second.jpg','late old-account read cannot commit');
pending.get('second-user:two').resolve({_coverBlob:{id:'two',size:12}});await new Promise(resolve=>setImmediate(resolve));
assert.equal(useOfflineCoverUrl('two','second.jpg'),'blob:two');assert.ok(revoked.includes('blob:one'));cleanup();
assert.equal(useOfflineCoverUrl('empty','empty.jpg'),'empty.jpg');runEffects();
pending.get('second-user:empty').resolve({_coverBlob:{id:'empty',size:0}});await new Promise(resolve=>setImmediate(resolve));
assert.equal(useOfflineCoverUrl('empty','empty.jpg'),'empty.jpg','empty cached covers use remote artwork');cleanup();
console.log('PASS offline artwork follows track/account identity and ignores stale storage reads');
{
 const {env,state,audio}=fixture();audio.paused=false;audio.currentTime=73;audio.pause=function(){this.paused=true;};
 Object.assign(env,{activeEl:()=>audio,offlineAccountRef:{current:'account'},blockedRef:{current:new Set()},isPlayingRef:{current:true},notePreviewRef:{current:null},resumeAndPlay:a=>{a.paused=false;state.playing=true;},loadOnActive:()=>{throw Error('must not reload an unchanged source');}});
 env.sideLoadedIdRef[0].current='song';env.cancelNotePreviewRef.current=()=>false;
 const lease=callback('acquireNotePreview',env)(()=>{});
 assert.equal(audio.paused,true);assert.equal(audio.currentTime,73);assert.equal(env.queueRef.current[0].id,'song');
 lease.release();assert.equal(audio.paused,false);assert.equal(audio.currentTime,73);assert.equal(env.currentIndexRef.current,0);
 audio.paused=true;
 callback('acquireNotePreview',env)(()=>{}).release();assert.equal(audio.paused,true,'previously paused music stays paused');
 audio.paused=false;const superseded=callback('acquireNotePreview',env)(()=>{});env.loadTokenRef.current++;superseded.release();assert.equal(audio.paused,true,'obsolete preview cannot resume over new playback');
 console.log('PASS actual player preview lease preserves queue/time, paused state and newer playback intent');
}
{
 const {env,audio}=fixture(),pending=deferred();let requests=0;
 Object.assign(env,{inactiveIdx:()=>0,crossfadingRef:{current:false},preloadingRef:{current:null},preloadVersionRef:{current:0},preloadedTargetRef:{current:0},readyListenerRef:[{current:null}],resolveUrl:()=>{requests++;return pending.promise;}});
 audio.addEventListener=()=>{};audio.removeEventListener=()=>{};audio.readyState=4;
 const preload=callback('preloadSide',env),first=preload(0);await preload(0);await preload(0);
 assert.equal(requests,1,'frequent transition ticks do not restart an in-flight download');
 pending.resolve('buffered');await first;assert.equal(env.sideReadyRef[0].current,true);
 console.log('PASS actual crossfade preloader deduplicates slow requests and reaches ready state');
}

{
 const {env,state,audio}=fixture(),pending=deferred();
 Object.assign(env,{activeEl:()=>audio,syncPositionState:()=>{},crossfadingRef:{current:false},navigator:{userAgent:'Chrome'},playbackErrorMessage:()=> 'Try again'});
 audio.playbackRate=.75;audio.defaultPlaybackRate=.75;audio.preservesPitch=false;
 audio.play=()=>pending.promise;
 const resume=callback('resumeAndPlay',env),request=resume(audio);
 assert.equal(audio.playbackRate,1,'resume restores normal speed before audio starts');assert.equal(audio.defaultPlaybackRate,1);assert.equal(audio.preservesPitch,true);
 env.loadTokenRef.current++;state.playing=false;pending.resolve();await request;
 assert.equal(state.playing,false,'a stale resume cannot mark a newer track playing');
 console.log('PASS delayed resume cannot overwrite a newer playback request');
}
{
 const {env,audio}=fixture();let reloads=0,resumes=0;
 Object.assign(env,{activeEl:()=>audio,currentTrack:{id:'song'},retryRef:{current:new Map([['song',1]])},loadOnActive:()=>reloads++,resumeAndPlay:()=>resumes++});
 audio.paused=true;audio.error={code:4};callback('togglePlay',env)();
 assert.equal(reloads,1);assert.equal(resumes,0);assert.equal(env.retryRef.current.has('song'),false,'explicit retry resets recovery cooldown');
 console.log('PASS pressing Play on a failed source reloads it instead of repeating a failed play');
}

{
 const {env,calls,state,audio}=fixture();env.resolveUrl=async()=> 'https://test/slow';audio.play=()=>new Promise(()=>{});
 env.withReadTimeout=()=>Promise.reject(Object.assign(Error('start timeout'),{code:'READ_TIMEOUT'}));
 await callback('loadOnActive',env)({id:'song'});await Promise.resolve();await Promise.resolve();
 assert.equal(state.playing,false);assert.ok(calls.includes('pause'),'a stalled startup is stopped before a late play can begin');assert.ok(calls.includes('error'),'user receives a recoverable startup error');
 console.log('PASS stalled song startup exits pending playback and provides retry feedback');
}

for(const phase of ['preferences','recommendations']){
 const {env,state}=fixture(),pending=deferred(),started=deferred();
 env.getUserMusicPreferences=async()=>({});env.preparedRadio={current:null};env.setAutoplayLoading=()=>{};env.recommendationRef={current:null};env.autoEnabled={current:true};env.autoQueueLoadingRef={current:false};env.offlineAccountRef={current:'owner'};
 let requests=0;
 env.getUserGenres=()=>phase==='preferences'?pending.promise:Promise.resolve([]);
 env.buildAutoQueue=()=>{requests++;started.resolve();return pending.promise;};
 const request=callback('extendWithGenreRadio',env)({id:'song'});
 if(phase==="recommendations")await started.promise;
 env.queueRef.current=[{id:'song'},{id:'listener-pick'}];
 pending.resolve([{id:'radio'}]);
 assert.equal(await request,true);
 assert.equal(state.index,1,'listener-selected song wins over delayed autoplay');
 assert.equal(state.queue,undefined,'discard stale recommendations');
 assert.equal(requests,phase==='preferences'?0:1);
}

import {commitAudioHandoff,transitionDuration} from '../src/lib/audioHandoff.js';
const watchStart=source.indexOf('    const pending = pendingHandoffRef.current;');
const watchEnd=source.indexOf('  }, [queue, cancelCrossfade, preloadNextTrack]',watchStart);
assert.ok(watchStart>0 && watchEnd>watchStart);
for(const name of ['beginCrossfade','beginGapless']){
 for(const phase of ['resume','play']){
  const {env,audio,state}=fixture(),waiting=deferred();
  const incoming={duration:180,paused:true,play(){this.paused=false;return waiting.promise;},pause(){this.paused=true;}};
  const ctx={state:phase==='resume'?'suspended':'running',resume:()=>waiting.promise};
  const ref=current=>({current});
  let recovered=0,prepared=0;
  audio.duration=200;audio.currentTime=197;audio.ended=name==='beginGapless';
  Object.assign(env,{protectPlaybackRate,requestedRate:ref(1),commitAudioHandoff,transitionDuration,ensureGraph:()=>ctx,audioCtxRef:ref(ctx),
   queueRef:ref([{id:'song'},{id:'next'}]),pendingHandoffRef:ref(null),transitionVersionRef:ref(0),
   crossfadingRef:ref(false),pureRemoteRef:ref(false),sideReadyRef:[ref(true),ref(true)],
   sideLoadedIdRef:[ref('song'),ref('next')],inactiveIdx:()=>1,els:()=>[audio,incoming],activeEl:()=>audio,
   soundGraphRef:ref(null),crossfadeTimerRef:ref(null),preloadedTargetRef:ref(1),preloadVersionRef:ref(0),
   readyListenerRef:[ref(null),ref(null)],handleEndedRef:ref(()=>recovered++),preloadNextTrack:()=>prepared++});
  env.cancelCrossfade=callback('cancelCrossfade',env);
  const watch=new Function(...Object.keys(env),'queue',source.slice(watchStart,watchEnd));
  const pending=callback(name,env)(1,3,3);
  assert.equal(env.crossfadingRef.current,true);
  watch(...Object.values(env),env.queueRef.current);
  assert.equal(env.crossfadingRef.current,true,'unchanged destination keeps the handoff alive');
  env.queueRef.current=[{id:'song'},{id:'replacement'}];
  watch(...Object.values(env),env.queueRef.current);
  assert.equal(env.crossfadingRef.current,false);
  assert.equal(incoming.paused,true);
  assert.equal(recovered,audio.ended?1:0);assert.equal(prepared,audio.ended?0:1);
  waiting.resolve();assert.equal(await pending,false);
  assert.equal(state.index,undefined,'late completion cannot promote the replaced destination');
 }
}
console.log('PASS replaced crossfade and gapless targets during resume and play');

// TV output invalidates in-flight local loads and suppresses local resumes.
{
 const {env,calls}=fixture(),pending=deferred();env.resolveUrl=()=>pending.promise;
 const load=callback('loadOnActive',env),request=load({id:'song'});
 env.externalPlaybackRef.current={};env.loadTokenRef.current++;
 pending.resolve('https://test/song');await request;
 await load({id:'next'});
 assert.equal(calls.includes('play'),false);
 console.log('PASS external TV output blocks pending and new local playback loads');
}

{
 const {env,calls,state}=fixture();env.isPlayingRef={current:true};
 const controls={pausePlayback(){}};
 callback('setExternalPlayback',env)(controls);
 assert.equal(env.externalPlaybackRef.current,controls);
 assert.equal(env.isPlayingRef.current,false);assert.equal(state.playing,false);
 assert.ok(calls.includes('pause'));assert.equal(env.loadTokenRef.current,1);
 console.log('PASS TV handoff silences native audio and invalidates outstanding local loads');
}

// Upcoming TV entries carry display metadata only. Resolving audio must still
// apply catalog approval and blocking rules on the receiving device.
{
 const {env}=fixture();env.blockedRef={current:new Set()};env.offlineAccountRef={current:null};env.getRecord=async()=>null;env.navigator={onLine:true};
 let approved=false;
 env.base44={entities:{Track:{get:async id=>({id,uploader_id:'artist',is_published:approved,approval_status:approved?'approved':'pending',audio_url:'https://test/approved-song'})}}};
 const resolve=callback('resolveUrl',env);
 await assert.rejects(resolve({id:'lazy',_tv_requires_approval:true},0),/unavailable/);
 approved=true;assert.equal(await resolve({id:'lazy',_tv_requires_approval:true},0),'https://test/approved-song');
 env.blockedRef.current.add('artist');await assert.rejects(resolve({id:'lazy',_tv_requires_approval:true},0),/blocked/);
 console.log('PASS on-demand TV audio validates approval and blocked uploaders before playback');
}

{
 const nativeAudio={current:true};
 const env={nativeAudio,configurePlaybackSession(){},audioCtxRef:{current:null}};
 assert.equal(callback('ensureGraph',env)(),null,'native accounts never allocate an AudioContext');
 assert.equal(callback('graphNeeded',{nativeAudio})(),false,'stored transitions and effects cannot force a graph');
 assert.equal(await callback('beginCrossfade',{nativeAudio})(),false,'native accounts finish the original track before handoff');
 console.log('PASS account-selected native playback bypasses processing and overlap');
}
