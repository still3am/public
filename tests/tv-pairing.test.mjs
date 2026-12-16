import assert from 'node:assert/strict';
import {tvSessionId,pairingURL,parseTVPairing,saveTVPairing,pendingTVPairing,captureTVPairing,clearTVPairing,pairingAttempt,PAIR_TTL} from '../src/lib/tvPairing.js';
import {hiddenPlaybackPalette} from '../src/lib/playbackAppearance.js';
import fs from 'node:fs';
import ts from 'typescript';
const values=new Map(),storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
const now=Date.now(),pair={code:'000012',session:'12345678-abcd-1234-abcd-123456789abc',expires:now+PAIR_TTL};
for(const origin of ['https://publicmusic.base44.app','https://preview-sandbox--test.base44.app','https://music.example.org']){
 const url=pairingURL(origin,pair);assert.equal(new URL(url).origin,origin);assert.deepEqual(parseTVPairing(url,now),pair);
 assert.equal(new URL(url).hash,'');assert(!url.includes('access_token'));
}
assert.equal(new URL(pairingURL('http://localhost:5173',pair)).origin,'https://publicmusic.base44.app');
assert.equal(new URL(pairingURL('https://app.base44.com',pair)).origin,'https://publicmusic.base44.app');
assert.throws(()=>parseTVPairing(pairingURL('https://publicmusic.base44.app',pair),pair.expires+1),/expired/);
assert.throws(()=>parseTVPairing('https://publicmusic.base44.app/?tv=123'),/invalid/);
assert.equal(parseTVPairing('https://example.com/profile/user'),null);
saveTVPairing(pair,storage);assert.deepEqual(pendingTVPairing(storage,now),pair);assert.deepEqual(pendingTVPairing(storage,now+3000),pair,'pending connection survives login navigation and reload');assert.equal(pendingTVPairing(storage,pair.expires+1),null);
for(let i=0;i<5;i++)assert.equal(pairingAttempt(now+i,storage),0);assert.ok(pairingAttempt(now+10,storage)>0);assert.equal(pairingAttempt(now+61000,storage),0);
assert.equal(hiddenPlaybackPalette(null),false);assert.equal(hiddenPlaybackPalette('Original'),false);assert.equal(hiddenPlaybackPalette('Black Cherry'),true);
console.log('PASS correct environment pairing URLs, leading zeros, login persistence, expiry, rate limiting and applied-palette rules');
// Execute the actual scanner callback, including the native-camera decode route.
const source=fs.readFileSync('src/components/QRScannerModal.jsx','utf8'),ast=ts.createSourceFile('scanner.jsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JSX);let callback;
function visit(node){if(ts.isVariableDeclaration(node)&&node.name.getText(ast)==='handle')callback=node.initializer.arguments[0].getText(ast);ts.forEachChild(node,visit);}visit(ast);
let handled=false,closed=0,path='',error='',events=[];
let pairCallbacks=0;
const env={onTVPairRef:{current:()=>pairCallbacks++},handledRef:{get current(){return handled;},set current(value){handled=value;}},onCloseRef:{current:()=>closed++},nav:value=>path=value,setError:value=>error=value,parseTVPairing,saveTVPairing,window:{location:{origin:'https://publicmusic.base44.app'},dispatchEvent:e=>events.push(e)},CustomEvent:class{constructor(type,init){this.type=type;this.detail=init.detail;}},Event:class{constructor(type){this.type=type;}}};
const handle=new Function(...Object.keys(env),'return ('+callback+')')(...Object.values(env));handle(pairingURL('https://publicmusic.base44.app',pair));assert.equal(closed,1);assert.equal(pairCallbacks,1);assert.match(path,/^\/\?tv=000012/);assert.equal(events.find(e=>e.type==='public:tv-pair').detail.code,'000012');assert(events.some(e=>e.type==='public:open-connect'));
handled=false;handle('https://publicmusic.base44.app/?tv=12');assert.match(error,/invalid/);assert.equal(pairCallbacks,1);clearTVPairing();
console.log('PASS real scanner callback accepts TV URLs, opens Connect, preserves pairing and rejects invalid codes');

values.set('public:tv-attempts','{}');
assert.equal(pairingAttempt(now+130000,storage),0);
const previousStorage=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
try {
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,get(){throw Error('storage unavailable')}});
 saveTVPairing(pair);assert.deepEqual(pendingTVPairing(undefined,now),pair);
 for(let i=0;i<5;i++)assert.equal(pairingAttempt(now+210000+i),0);
 assert.ok(pairingAttempt(now+210010)>0);
} finally {
 if(previousStorage)Object.defineProperty(globalThis,'sessionStorage',previousStorage);
 else delete globalThis.sessionStorage;
}

const fallback=tvSessionId({getRandomValues:bytes=>bytes.fill(10)});
assert.equal(fallback,'0a'.repeat(16));
assert.equal(parseTVPairing(pairingURL('https://publicmusic.base44.app',{...pair,session:fallback}),now).session,fallback);
