import {readFileSync} from 'node:fs';
function makeHarness(source, outcomes) {
  const start=source.indexOf(' async function readPage(job,position,append){');
  const end=source.indexOf('\n useEffect(()=>{',start);
  if(start<0||end<0)throw Error('Could not extract hook readPage');
  let state={key:'account',rows:[{id:'existing'}],loading:false,error:'',next:null};
  let valid=true,calls=0;
  const current=()=>valid, setState=fn=>{state=fn(state);};
  const loadPickerPage=async()=>{const next=outcomes[calls++];if(!next)throw Error('Unexpected call');if(next.invalidate)valid=false;if(next.error)throw Error('temporary failure');return next;};
  const withReadTimeout=p=>p;
  const pickableTracks=rows=>rows.filter(row=>!row.blocked);
  const readPage=new Function('current','setState','loadPickerPage','withReadTimeout','pickableTracks','readTrackMetadata','filterRef','empty',source.slice(start,end)+'\nreturn readPage;')(current,setState,loadPickerPage,withReadTimeout,pickableTracks,()=>{}, {current:{}}, {});
  const job={key:'account',version:1,saved:[],plan:{},next:null,failed:null,busy:false,fetched:new Set(['existing'])};
  return {readPage,job,state:()=>state,calls:()=>calls};
}
const position={batch:0,cursor:'0'},next={batch:0,cursor:'1'};
const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify({actual:a,expected:b}));};
async function verify(source){
  const retry=makeHarness(source,[{rows:[{id:'blocked',blocked:true}],next},{error:true},{rows:[{id:'blocked',blocked:true}],next},{rows:[{id:'fresh'}],next:null}]);
  await retry.readPage(retry.job,position,true);eq([...retry.job.fetched],['existing']);eq(retry.job.failed,{position,append:true});eq(retry.job.busy,false);
  await retry.readPage(retry.job,retry.job.failed.position,retry.job.failed.append);eq(retry.state().rows.map(r=>r.id),['existing','fresh']);eq(retry.state().error,'');eq(retry.calls(),4);eq(retry.job.failed,null);
  const duplicate=makeHarness(source,[{rows:[{id:'existing'}],next}]);await duplicate.readPage(duplicate.job,position,true);eq(duplicate.job.failed,{position,append:true});eq([...duplicate.job.fetched],['existing']);eq(duplicate.job.busy,false);
  const invalidated=makeHarness(source,[{rows:[{id:'new'}],next:null,invalidate:true}]);await invalidated.readPage(invalidated.job,position,true);eq([...invalidated.job.fetched],['existing']);eq(invalidated.job.busy,false);eq(invalidated.state().rows.map(r=>r.id),['existing']);
  const good=makeHarness(source,[{rows:[{id:'new'}],next:null}]);await good.readPage(good.job,position,true);eq([...good.job.fetched],['existing','new']);eq(good.state().rows.map(r=>r.id),['existing','new']);eq(good.job.failed,null);
}

await verify(readFileSync(new URL('../src/hooks/usePagedTrackPicker.js',import.meta.url),'utf8'));
console.log('paged picker scan transaction: retry, duplicate guard, invalidated account and successful commit passed');
