import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {EventEmitter} from 'node:events';
import * as protocol from '../src/lib/tvProtocol.js';
import * as pairing from '../src/lib/tvPairing.js';
import * as appearanceRules from '../src/lib/playbackAppearance.js';
let flowEnabled=true;let useAppearance;const reservedCodes=[];

// Execute the real controller and receiver hooks with a deterministic data
// channel and player. All messages, acknowledgements and reconnects are real
// hook behavior. Hardware decoding and browser autoplay require device tests.
let activeRunner;
const scheduled=new Set();
class Hooks {
 constructor(fn){this.fn=fn;this.values=[];this.refs=[];this.effects=[];this.alive=true;}
 run(){activeRunner=this;this.si=0;this.ri=0;this.ei=0;this.pending=[];this.result=this.fn();activeRunner=null;for(const action of this.pending)action();}
 schedule(){if(this.alive)scheduled.add(this);}
 stop(){this.alive=false;for(const item of this.effects)item?.cleanup?.();scheduled.delete(this);}
}
const React={
 useState(initial){const h=activeRunner,i=h.si++;if(!(i in h.values))h.values[i]=typeof initial==='function'?initial():initial;return [h.values[i],value=>{const next=typeof value==='function'?value(h.values[i]):value;if(next!==h.values[i]){h.values[i]=next;h.schedule();}}];},
 useRef(initial){const h=activeRunner,i=h.ri++;return h.refs[i]??(h.refs[i]={current:initial});},
 useCallback(fn){return fn;},
 useEffect(fn,deps){const h=activeRunner,i=h.ei++,old=h.effects[i];if(!old||!deps||deps.some((v,j)=>v!==old.deps?.[j]))h.pending.push(()=>{old?.cleanup?.();h.effects[i]={deps,cleanup:fn()};});}
};
// useCallback must preserve identities, as React does, so effect cleanup cannot
// accidentally tear down a session during ordinary state updates.
React.useCallback=(fn,deps)=>{const ref=React.useRef(null);if(!ref.current||deps.some((x,i)=>x!==ref.current.deps[i]))ref.current={fn,deps};return ref.current.fn;};
let now=0,nextTimer=0;const timers=new Map();const realNow=Date.now;
globalThis.setTimeout=(fn,ms)=>{const id=++nextTimer;timers.set(id,{fn,at:now+(ms||0)});return id;};
globalThis.clearTimeout=id=>timers.delete(id);
globalThis.setInterval=(fn,ms)=>{const id=++nextTimer;timers.set(id,{fn,at:now+ms,interval:ms});return id;};
globalThis.clearInterval=id=>timers.delete(id);Date.now=()=>now;
const settle=async()=>{for(let i=0;i<30;i++){await Promise.resolve();const items=[...scheduled];scheduled.clear();for(const h of items)if(h.alive)h.run();}};
const tick=async ms=>{const target=now+ms;for(let count=0;count<10000;count++){await settle();const due=[...timers].filter(([,v])=>v.at<=target).sort((a,b)=>a[1].at-b[1].at)[0];if(!due)break;now=due[1].at;timers.delete(due[0]);if(due[1].interval)timers.set(due[0],{...due[1],at:now+due[1].interval});due[1].fn();}now=target;await settle();};
const peers=new Map();let serial=0,stallReceiver=false;
class Channel extends EventEmitter {
 constructor(){super();this.open=false;}
 send(data){if(!this.open)throw Error('Channel closed');const packet=structuredClone(data);queueMicrotask(()=>{if(this.other.open)this.other.emit('data',packet);});}
 close(){if(!this.open)return;this.open=false;this.other.open=false;queueMicrotask(()=>{this.emit('close');this.other.emit('close');});}
}
class FakePeer extends EventEmitter {
 constructor(id='phone-'+(++serial)){super();this.id=id;this.channels=[];if(peers.has(id)){queueMicrotask(()=>this.emit('error',{type:'unavailable-id'}));return;}peers.set(id,this);if(stallReceiver&&id.startsWith(protocol.TV_PREFIX)){stallReceiver=false;return;}queueMicrotask(()=>this.emit('open',id));}
 connect(id){const a=new Channel(),b=new Channel();a.other=b;b.other=a;this.channels.push(a);queueMicrotask(()=>{const tv=peers.get(id);if(!tv){a.emit('error',Error('Missing peer'));return;}a.open=b.open=true;tv.channels.push(b);tv.emit('connection',b);a.emit('open');});return a;}
 destroy(){if(peers.get(this.id)===this)peers.delete(this.id);for(const c of this.channels)c.close();}
 reconnect(){this.disconnected=false;this.emit('open',this.id);}
}
globalThis.window=new EventTarget();globalThis.CustomEvent=class extends Event{constructor(name,init){super(name);this.detail=init?.detail;}};
globalThis.location={hash:'',pathname:'/',search:'',host:'public.test',origin:'https://public.test'};globalThis.history={replaceState(){},state:null};
let flowColors=null,appliedPalette=null;
const saved=new Map([['public:player-flow','false']]);globalThis.localStorage=globalThis.sessionStorage={getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value),removeItem:key=>saved.delete(key)};
globalThis.MutationObserver=class {observe(){}disconnect(){}};
globalThis.document={documentElement:{getAttribute:()=>appliedPalette},querySelector:()=>null};globalThis.getComputedStyle=()=>({getPropertyValue:()=> '0 0% 8%'});
const catalog=id=>({id,title:'Track '+id,artist:'Artist',audio_url:'https://audio.test/'+id,cover_art_url:'https://cover.test/'+id,duration_seconds:180,is_published:true,approval_status:'approved'});
let fetchCount=0;
const base44={entities:{Track:{get:async id=>{fetchCount++;if(id==='private')return {...catalog(id),is_published:false};return catalog(id);}}}};
const {makeRecentTracker,getRecentPlays}=await import('../src/lib/recentPlays.js');
function load(path){const source=fs.readFileSync(path,'utf8').replace(/^import[^;]+;/gm,'').replaceAll("import('peerjs')","Promise.resolve({default:FakePeer})");const env={getFlowStyle:()=>({source:flowColors?"palette":"cover",colors:flowColors}),setFlowSource:()=>{},getPersonalThemePalette:()=>appliedPalette||"Original",useFlowPreference:()=>({enabled:flowEnabled}),getRecommendationTaste:async()=>({autoplay_enabled:true}),rememberSkip:async()=>{},makeRecentTracker,...protocol,digits:n=>n===6&&reservedCodes.length?reservedCodes.shift():protocol.digits(n),...pairing,...appearanceRules,...React,FakePeer,base44,usePlaybackAppearance:()=>useAppearance(),useAuth:()=>({user:{id:'listener'}})};const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;const module={exports:{}};new Function('module','exports',...Object.keys(env),js)(module,module.exports,...Object.values(env));return module.exports.default;}
useAppearance=load('src/hooks/usePlaybackAppearance.js');
const useController=load('src/hooks/useTVController.js'),useReceiver=load('src/hooks/useTVReceiver.js');
function player(initial){let notify=()=>{};const p={queue:[],currentIndex:-1,position:0,duration:0,isPlaying:false,volume:.6,muted:false,repeat:'off',shuffle:false,autoPlayNext:true,playbackRate:1,sleepTimerEndsAt:null,...initial};
 Object.defineProperty(p,'currentTrack',{get:()=>p.queue[p.currentIndex]});
 function change(values){Object.assign(p,values);notify();}
 const index=i=>{if(p.queue[i])change({currentIndex:i,position:0,duration:180,isPlaying:true});};
 Object.assign(p,{setAutoPlayNext:v=>change({autoPlayNext:v}),setRecommendationContext:v=>change({recommendations:v}),getPlaybackPosition:()=>p.position,setExternalPlayback:controls=>{p.external=controls;if(controls)change({isPlaying:false});},restoreSession:(s,autoplay)=>change({...s,duration:s.queue[s.currentIndex]?.duration_seconds||0,isPlaying:autoplay}),pausePlayback:()=>change({isPlaying:false}),resumePlayback:()=>change({isPlaying:true}),seek:position=>change({position}),setVolume:volume=>change({volume}),setMuted:muted=>change({muted}),setRepeat:repeat=>change({repeat}),setShuffle:shuffle=>change({shuffle}),setAutoPlayNext:autoPlayNext=>change({autoPlayNext}),setRecommendationContext:recommendationContext=>change({recommendationContext}),setQueue:queue=>change({queue}),playQueueItem:index,next:()=>index((p.currentIndex+1)%p.queue.length),prev:()=>index(Math.max(0,p.currentIndex-1)),clearQueue:()=>change({queue:[],currentIndex:-1,isPlaying:false,position:0,duration:0}),setSwipeLevel:duck=>change({duck}),setPlaybackRate:playbackRate=>change({playbackRate}),setSleepTimer:minutes=>change({sleepTimerEndsAt:minutes?now+minutes*60000:null}),bind:fn=>notify=fn});return p;
}
const phone=player({queue:[catalog('a'),catalog('b'),catalog('c')],currentIndex:1,position:72,duration:180,isPlaying:true}),tv=player();
const receiver=new Hooks(()=>useReceiver(tv)),controller=new Hooks(()=>useController(phone));tv.bind(()=>receiver.schedule());phone.bind(()=>controller.schedule());receiver.run();controller.run();await settle();
controller.result.setCode(receiver.result.code);await settle();await controller.result.connect();await settle();assert.match(receiver.result.pin,/^\d{4}$/);assert.equal(tv.isPlaying,false,'pairing does not start audio');receiver.result.accept();await settle();await tick(1000);
assert(phone.external,'local playback is locked during TV output');assert.equal(phone.isPlaying,false);assert.equal(tv.currentTrack.id,'b');assert.equal(tv.position,72);assert.equal(tv.isPlaying,true);assert.equal(controller.result.facade.currentTrack.id,'b');assert.equal(controller.result.facade.duration,180);assert.ok(Math.abs(controller.result.facade.position-72)<.1);assert.equal(controller.result.facade.queue.length,3);assert.equal(fetchCount,1,'handoff resolves the current song without waiting for upcoming songs');console.log('PASS connecting during playback automatically transfers full queue, index, clock and playback without duplicate local audio');
const stableQueue=controller.result.facade.queue,stableFade=controller.result.facade.setSwipeLevel,stableClock=controller.result.facade.getPlaybackPosition;await tick(500);assert.equal(controller.result.facade.queue,stableQueue);assert.equal(controller.result.facade.setSwipeLevel,stableFade);assert.equal(controller.result.facade.getPlaybackPosition,stableClock);console.log('PASS TV clock updates preserve queue identities and gesture/lyrics callbacks');
const stableVolume=controller.result.facade.setVolume,stableMuted=controller.result.facade.setMuted;
for(const volume of [.9,.8,.7]){controller.result.facade.setVolume(volume);await tick(32);assert.equal(controller.result.facade.setVolume,stableVolume);assert.equal(controller.result.facade.setMuted,stableMuted);}
await tick(300);assert.equal(tv.volume,.7);assert.equal(controller.result.facade.volume,.7);
console.log('PASS continuous TV volume changes preserve gesture callbacks and reach the receiver without reset');
tv.position=72.5;await tick(600);tv.position=73;await tick(600);
assert.equal(getRecentPlays()[0]?.id,'b','confirmed TV progress reaches the controlling device');
controller.result.facade.setPlaybackRate(.5);await tick(100);
assert.equal(tv.playbackRate,1,'TV music stays at original speed');
controller.result.facade.seek(120);await tick(100);assert.equal(tv.position,120);assert.ok(Math.abs(controller.result.facade.position-120)<.1);
const channel=[...peers.values()].find(p=>p.id.startsWith('phone-')).channels.at(-1);channel.other.send({...protocol.playerSnapshot(tv,0),position:0});await settle();assert.ok(controller.result.facade.position>=120,'stale acknowledgements cannot reset the playback clock');
controller.result.facade.togglePlay();await tick(100);assert.equal(tv.isPlaying,false);controller.result.facade.togglePlay();await tick(100);assert.equal(tv.isPlaying,true);
controller.result.facade.next();await tick(100);assert.equal(controller.result.facade.currentTrack.id,'c');controller.result.facade.prev();await tick(100);assert.equal(controller.result.facade.currentTrack.id,'b');
controller.result.facade.setShuffle(true);controller.result.facade.setRepeat('one');controller.result.facade.setVolume(.3);controller.result.facade.setMuted(true);await tick(400);assert.equal(tv.shuffle,true);assert.equal(tv.repeat,'one');assert.equal(tv.volume,.3);assert.equal(tv.muted,true);controller.result.facade.setAutoPlayNext(false);await tick(400);assert.equal(tv.autoPlayNext,false);assert.equal(controller.result.facade.autoPlayNext,false);assert.ok(tv.recommendationContext,'account taste reaches TV');
console.log('PASS autoplay preference and private recommendation context synchronize with TV');
console.log('PASS shared transport forwards pause, play, seeking, next, previous, shuffle, repeat, volume and mute with acknowledged TV state');
controller.result.facade.playTrackAt(['b','b','c'].map(id=>catalog(id)),1);await tick(300);
controller.result.facade.seek(44);await tick(200);
controller.result.facade.addToQueue(catalog('a'));await tick(300);
assert.equal(tv.currentIndex,1);assert.equal(tv.position,44);
controller.result.facade.removeFromQueue(1);await tick(300);
assert.equal(tv.currentTrack.id,'c');assert.equal(tv.position,0);
controller.result.facade.playTrackAt(['a','b','c'].map(id=>catalog(id)),1);await tick(300);
console.log('PASS repeated queue entries keep their index and removal starts the successor at zero');
controller.result.facade.addToQueue(catalog('d'));await tick(100);assert.deepEqual(tv.queue.map(t=>t.id),['a','b','c','d']);controller.result.facade.moveInQueue(3,2);await tick(100);assert.deepEqual(tv.queue.map(t=>t.id),['a','b','d','c']);controller.result.facade.removeFromQueue(0);await tick(100);assert.equal(tv.currentTrack.id,'b');assert.equal(tv.currentIndex,0);assert.equal(controller.result.facade.currentTrack.id,'b');console.log('PASS adding, reordering and removing queue entries preserve active song identity');
controller.result.facade.tv.setLyrics(true);await tick(200);assert.equal(receiver.result.preferences.lyrics,true);assert.equal(receiver.result.preferences.flow,true);controller.result.facade.tv.syncLyrics({trackId:'b',record:{lines:[{start_time_ms:0,text:'One'},{start_time_ms:1000,text:'Two'}]}});await tick(100);assert.equal(receiver.result.lyricsRecord.record.lines.length,2);console.log('PASS lyrics controls, automatic Flow and selected lyric records reach the receiver');
// Reconnect the real hooks over a replacement channel using the private session token.
const owner=[...peers.values()].find(p=>p.id.startsWith('phone-'));owner.channels.at(-1).close();await settle();assert.equal(controller.result.connected,false);controller.result.reconnect();await tick(2500);assert.equal(controller.result.connected,true);assert.equal(receiver.result.pin,'');assert.equal(controller.result.facade.currentTrack.id,'b');console.log('PASS reconnect resumes the existing session without another confirmation or duplicate queue transfer');
saved.set('public-hidden-palettes-found:listener','1');window.dispatchEvent(new Event('public-theme-change'));await tick(100);assert.equal(controller.result.facade.flow.available,true,'unlocking alone does not disable Flow');
appliedPalette='Black Cherry';window.dispatchEvent(new Event('public-theme-change'));await tick(200);
assert.equal(controller.result.facade.flow.available,true);
assert.equal(controller.result.facade.flow.enabled,true);
assert.equal(receiver.result.preferences.hiddenPalette,true);
assert.equal(receiver.result.preferences.flow,true,'Black Cherry retains Flow');
assert.equal(controller.result.facade.flow.colors,null);
assert.equal(receiver.result.preferences.flowColors,null);
flowColors=['#123456','#abcdef'];window.dispatchEvent(new Event('public-theme-change'));await tick(500);
assert.deepEqual(receiver.result.preferences.flowColors,flowColors);
assert.deepEqual(controller.result.facade.flow.colors,flowColors);
flowColors=null;window.dispatchEvent(new Event('public-theme-change'));await tick(500);
assert.equal(receiver.result.preferences.flowColors,null);
flowEnabled=false;controller.schedule();await tick(600);
assert.equal(receiver.result.preferences.flow,false,'switch off on hidden palette');
flowEnabled=true;controller.schedule();await tick(600);
assert.equal(receiver.result.preferences.flow,true,'switch on without switching palettes');
appliedPalette=null;window.dispatchEvent(new Event('public-theme-change'));await tick(200);assert.equal(controller.result.facade.flow.available,true);assert.equal(receiver.result.preferences.hiddenPalette,false);
receiver.result.setPresentation({lyrics:false,flowRequested:true});await tick(600);assert.equal(controller.result.facade.tv.lyrics,false);assert.equal(controller.result.facade.flow.enabled,true);
tv.setVolume(.45);tv.setRepeat('all');tv.setShuffle(false);
receiver.result.seek(22);await tick(600);assert.equal(controller.result.facade.volume,.45);assert.equal(controller.result.facade.repeat,'all');assert.equal(controller.result.facade.shuffle,false);assert.ok(Math.abs(controller.result.facade.position-22)<.8);
console.log('PASS active hidden palettes preserve Flow on both devices and follow the account switch');
flowEnabled=false;controller.schedule();await tick(600);assert.equal(controller.result.facade.flow.enabled,false);assert.equal(receiver.result.preferences.flow,false);
// Clock reports cannot turn an account preference back on.
await tick(1000);assert.equal(receiver.result.preferences.flow,false);assert.equal(controller.result.facade.flow.enabled,false);
flowEnabled=true;controller.schedule();await tick(600);assert.equal(receiver.result.preferences.flow,true);assert.equal(controller.result.facade.flow.enabled,true);
console.log('PASS profile Flow preference switches connected TV off/on and stays off across state reports');
const disconnect=controller.result.disconnect(true);await tick(100);await disconnect;await settle();assert.equal(tv.isPlaying,false);assert.equal(phone.external,null);assert.equal(phone.isPlaying,true);assert.equal(phone.currentTrack.id,'b');assert.equal(controller.result.active,false);console.log('PASS switching to this device waits for TV silence and restores queue and playback');
// A lost controlling device cannot leave the TV playing indefinitely.
controller.result.setCode(receiver.result.code);await settle();await controller.result.connect();await settle();receiver.result.accept();await tick(1000);assert.equal(tv.isPlaying,true);receiver.result.release();await settle();assert.equal(controller.result.active,false);assert.equal(phone.isPlaying,false);await tick(150);assert.match(receiver.result.code,/^\d{6}$/,'wait for the receiver to rotate its released code');
controller.result.setCode(receiver.result.code);await settle();await controller.result.connect();await settle();receiver.result.accept();await tick(1000);
const missingPhone=[...peers.values()].find(p=>p.id.startsWith('phone-'));missingPhone.channels.at(-1).close();await settle();controller.stop();await tick(protocol.TV_LEASE+1000);assert.equal(tv.isPlaying,false);receiver.stop();
assert(!JSON.stringify(protocol.playerSnapshot(phone)).includes('audio_url'),'audio URLs never cross the control channel');assert.equal(protocol.remoteClock({position:10,duration:180,isPlaying:false,receivedAt:10},1010),10);assert.equal(protocol.remoteClock({position:10,duration:180,isPlaying:true,receivedAt:10},510),10.5);assert.throws(()=>protocol.mediaIds(['']),/unavailable/);assert.throws(()=>protocol.mediaIds(Array(1001).fill('a')),/large/);console.log('PASS disconnect cleanup, heartbeat silence lease and queue bounds');
reservedCodes.push('000123','000124');
const reserved=new FakePeer(protocol.TV_PREFIX+'000123'),fresh=new Hooks(()=>useReceiver(player()));fresh.run();await settle();
assert.equal(fresh.result.code,'000124','occupied signaling IDs are retried without reusing the active code');
assert.match(fresh.result.code,/^\d{6}$/);
const oldCode=fresh.result.code;await tick(pairing.PAIR_TTL+1000);assert.notEqual(fresh.result.code,oldCode,'unused pairing codes expire and rotate');
fresh.stop();reserved.destroy();
console.log('PASS six-digit leading zeros, signaling reservation collision recovery and unused-code expiry');
stallReceiver=true;const hungPlayer=player(),hanging=new Hooks(()=>useReceiver(hungPlayer));hungPlayer.bind(()=>hanging.schedule());hanging.run();await settle();
assert.equal(hanging.result.code,'');await tick(12050);assert.equal(hanging.result.startup,'error');assert.match(hanging.result.error,/timed out/);
hanging.result.retry();await settle();assert.equal(hanging.result.startup,'ready');assert.match(hanging.result.code,/^\d{6}$/);
const scannerPlayer=player(),scanned=new Hooks(()=>useController(scannerPlayer));scannerPlayer.bind(()=>scanned.schedule());scanned.run();await settle();
window.dispatchEvent(new CustomEvent('public:tv-pair',{detail:{code:hanging.result.code,session:hanging.result.pairSession,expires:hanging.result.expires}}));await settle();
assert.match(hanging.result.pin,/^\d{4}$/,'a valid in-app scan starts pairing without manual code entry');hanging.result.accept();await tick(1000);assert.equal(scanned.result.connected,true);
scanned.stop();hanging.stop();
console.log('PASS startup timeout and retry, manual reconnect and automatic pairing after a scan');
// A TV listener may decline or walk away from the PIN screen. No automatic acceptance.
pairing.resetPairingAttempts();
const declinedPlayer=player(), declinedTV=new Hooks(()=>useReceiver(declinedPlayer));declinedPlayer.bind(()=>declinedTV.schedule());declinedTV.run();
const deniedPhone=player(), denied=new Hooks(()=>useController(deniedPhone));deniedPhone.bind(()=>denied.schedule());denied.run();await settle();
denied.result.setCode(declinedTV.result.code);await settle();await denied.result.connect();await settle();
assert.match(declinedTV.result.pin,/^\d{4}$/);const declinedCode=declinedTV.result.code;
declinedTV.result.decline();await settle();assert.equal(declinedTV.result.paired,false);assert.equal(declinedTV.result.pin,'');
assert.equal(denied.result.active,false);assert.equal(denied.result.connecting,false);assert.equal(deniedPhone.external,null);
assert.notEqual(declinedTV.result.code,declinedCode,'decline rotates the code');
denied.stop();declinedTV.stop();
pairing.resetPairingAttempts();
const agedPlayer=player(),agedTV=new Hooks(()=>useReceiver(agedPlayer));agedPlayer.bind(()=>agedTV.schedule());agedTV.run();
const agedPhone=player(),agedController=new Hooks(()=>useController(agedPhone));agedPhone.bind(()=>agedController.schedule());agedController.run();await settle();
agedController.result.setCode(agedTV.result.code);await settle();await agedController.result.connect();await settle();assert.match(agedTV.result.pin,/^\d{4}$/);
now+=pairing.TV_CONFIRM_TIMEOUT+1; // Simulate suspended timers without executing them.
window.dispatchEvent(new Event('focus'));await settle();
assert.equal(agedTV.result.paired,false);assert.equal(agedTV.result.pin,'');assert.equal(agedController.result.connecting,false);assert.equal(agedController.result.active,false);
agedTV.result.accept();await settle();assert.equal(agedTV.result.paired,false,'stale approval cannot start playback');
agedController.stop();agedTV.stop();
console.log('PASS declined and suspended-expired PIN requests cannot connect or start playback');
Date.now=realNow;
