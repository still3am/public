import assert from 'node:assert/strict';
import fs from 'node:fs';
import {publicCatalogInfoAllowed} from '../src/lib/trackFacts.js';
// Run the real component's state/effect logic without a JSX/browser dependency.
const source=fs.readFileSync(new URL('../src/components/TrackCatalogLyrics.jsx',import.meta.url),'utf8');
const body=source.replace(/^import[^;]+;/gm,'').replace('export default function','function').split('  return <section')[0]+'  return {state,allowLookup,identity};\n}\nreturn TrackCatalogLyrics;';
let effects=[],requests=[],nextState=[],storedState,player={};
const run=new Function('useEffect','useState','useRef','usePlayer','publicCatalogInfoAllowed','findLyricsCatalog',body)(
 fn=>effects.push(fn),value=>[typeof value==='object'?storedState??value:value,v=>nextState.push(v)],value=>({current:value}),()=>player,publicCatalogInfoAllowed,(track,options)=>{requests.push({track,signal:options.signal});return new Promise(()=>{});}
);
const published={id:'synthetic',title:'Example song',artist:'Example performer',duration_seconds:42,is_published:true,approval_status:'approved'};
storedState={identity:JSON.stringify(['synthetic','Example song','Example performer',42,true]),loading:false,result:{available:true,text:'Previously resolved synthetic words'},error:''};
for(const status of [{is_published:false},{approval_status:'pending'},{approval_status:'rejected'},{is_published:undefined,approval_status:undefined},{title:''}]){
 effects=[];requests=[];nextState=[];
 const result=run({track:{...published,...status,lyrics_text:'  My private synthetic words  '}});
 assert.equal(result.allowLookup,false);
 assert.deepEqual(result.state,{loading:false,result:{available:true,text:'My private synthetic words'},error:''});
 effects.at(-1)();
 assert.equal(requests.length,0);
 assert.equal(nextState.length,0);
 const empty=run({track:{...published,...status,lyrics_text:'  '}});
 assert.deepEqual(empty.state,{loading:false,result:null,error:''});
}
effects=[];requests=[];
let result=run({track:published});
assert.equal(result.allowLookup,true);
assert.equal(result.state.result.text,'Previously resolved synthetic words');
const cleanup=effects.at(-1)();
assert.equal(requests.length,1);
assert.equal(requests[0].track.id,published.id);
assert.equal(requests[0].signal.aborted,false);
cleanup();assert.equal(requests[0].signal.aborted,true);
player={currentTrack:{id:'synthetic'},duration:43};
effects=[];result=run({track:published});
assert.equal(result.state.loading,true);
const cleanup2=effects.at(-1)();assert.equal(requests.at(-1).track.duration_seconds,43);cleanup2();
console.log('PASS five ineligible statuses, saved/empty local lyrics, stale view isolation, public lookup, abort and duration changes');
