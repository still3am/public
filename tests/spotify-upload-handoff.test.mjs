import './brand-fixture.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {canUploadMusic} from '../src/lib/creatorAccess.js';
let states=[],si=0,location={pathname:'/upload',search:''},user={id:'creator',creator_role:'uploader'},copied='',submitted=[],uploadOptions,items=[],retried=[];
const createElement=(type,props,...children)=>({type,props:{...props,children:children.flat(Infinity)}});
const nodes=n=>n&&typeof n==='object'?[n,...(n.props?.children||[]).flatMap(nodes)]:[];
const label=n=>n?.props?.role==="img"&&n.props["aria-label"]?n.props["aria-label"]:n?.type===globalThis.BrandMark?"PUBLIC":(n?.props?.children||[]).map(c=>typeof c==='string'||typeof c==='number'?String(c):label(c)).join('');
Object.defineProperty(globalThis,'navigator',{value:{clipboard:{writeText:async value=>{copied=value;}}},configurable:true});
const deps={React:{createElement},canUploadMusic,useState:initial=>{const i=si++;if(!(i in states))states[i]=initial;return [states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v;}];},useRef:()=>({current:null}),useEffect:()=>{},Link:'a',useLocation:()=>location,useAuth:()=>({user}),useUpload:()=>({items,retry:id=>retried.push(id),addFiles:async (items,options)=>{submitted=items;uploadOptions=options;}}),useUploadsEnabled:()=>({loading:false,enabled:true}),AUDIO_ACCEPT:'audio/*',IMAGE_ACCEPT:'image/*',isAudioFile:()=>true,UploadBatchProgress:'upload-progress'};
for(const name of ['ArrowUpRight','ArrowUp','ArrowRight','ArrowLeft','Plus','Music2','Check','Loader2'])deps[name]=name;
globalThis.__spotifyUpload=deps;
let source=fs.readFileSync('src/pages/Upload.jsx','utf8').replace(/^import[^;]+;/gm,'');source=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.ESNext}}).outputText;
const {default:Upload}=await import('data:text/javascript;base64,'+Buffer.from('const {'+Object.keys(deps).join(',')+'}=globalThis.__spotifyUpload;\n'+source).toString('base64'));
const render=()=>{si=0;return Upload();};
const key='a'.repeat(64),spotify='https://open.spotify.com/track/0VjIjW4GlUZAMYd2vXMi3b';location.search='?'+new URLSearchParams({request:key,request_title:'Blinding Lights',request_artist:'The Weeknd',request_source:spotify}).toString();
let tree=render();assert.ok(nodes(tree).some(n=>n.props['aria-label']==='Requested song'));assert.ok(nodes(tree).some(n=>n.type==='a'&&n.props.href===spotify));assert.ok(nodes(tree).some(n=>n.type==='a'&&n.props.to==='/music-requests?request='+key));
await nodes(tree).find(n=>n.type==='button'&&label(n)==='Copy song details').props.onClick();assert.equal(copied,'Blinding Lights — The Weeknd');assert.ok(nodes(tree).some(n=>n.props['aria-label']==='Add audio files'));
assert.ok(!nodes(tree).some(n=>n.type==='upload-progress'));
assert.ok(nodes(tree).find(n=>n.type==='button'&&label(n)==='Choose files').props.disabled);
const selected=[{id:'selected'}];
const findFileInput=current=>nodes(current).find(n=>n.type==='input'&&n.props.type==='file');
findFileInput(tree).props.onChange({target:{files:selected}});
assert.equal(submitted.length,0);
nodes(tree).find(n=>n.type==='input'&&n.props.type==='checkbox').props.onChange({target:{checked:true}});
tree=render();
assert.equal(nodes(tree).find(n=>n.type==='button'&&label(n)==='Choose files').props.disabled,false);
findFileInput(tree).props.onChange({target:{files:selected}});
assert.deepEqual(submitted,selected);
assert.equal(uploadOptions.autoUpload,true);
assert.equal(uploadOptions.rightsConfirmed,true);
nodes(tree).find(n=>n.type==='button'&&label(n)==='Catalog only').props.onClick();
tree=render();
assert.equal(nodes(tree).find(n=>n.type==='button'&&label(n)==='Catalog only').props['aria-pressed'],true);
findFileInput(tree).props.onChange({target:{files:selected}});
assert.equal(uploadOptions.catalogOnly,true);
items=[{id:'file',title:'Audio',status:'uploading',phase:'transferring'}];
tree=render();
assert.ok(nodes(tree).some(n=>n.type==='upload-progress'&&n.props.pending.length===1));
assert.ok(!nodes(tree).some(n=>n.props['aria-label']==='Add audio files'));
assert.ok(!nodes(tree).some(n=>n.type==='input'));
items=[{id:'file',title:'Audio',status:'done',releaseStatus:'approved'}];
tree=render();
assert.ok(!nodes(tree).some(n=>n.type==='upload-progress'));
assert.ok(nodes(tree).some(n=>n.props['aria-label']==='Add audio files'));
items=[{id:'failed',title:'Problem Song',status:'error',error:'ensureHighResCover(file).catch is not a function'}];
tree=render();
assert.ok(!nodes(tree).some(n=>n.type==='upload-progress'||n.type==='li'));
assert.doesNotMatch(label(tree),/ensureHighResCover|Problem Song|Upload results/);
assert.match(label(tree),/1 song couldn’t upload/);
nodes(tree).find(n=>n.type==='button'&&label(n)==='Retry uploads').props.onClick();
assert.deepEqual(retried,['failed']);
items=[{id:'preview',title:'Preview Block',status:'ready',issue:'preview-unavailable',error:'Technical details'}];
tree=render();
assert.ok(nodes(tree).some(n=>n.props.href==='https://publicmusic.base44.app/upload'&&label(n)==='Open PUBLIC'));
assert.ok(!nodes(tree).some(n=>n.type==='button'&&label(n)==='Retry uploads'));
items=[];
location.search='?'+new URLSearchParams({request_title:'Fake',request_artist:'Name',request_source:'https://evil.test/track/x'}).toString();tree=render();assert.ok(!nodes(tree).some(n=>n.props['aria-label']==='Requested song'));
user={id:'listener',role:'user'};location.search='?'+new URLSearchParams({request_title:'Song',request_artist:'Artist',request_source:spotify}).toString();tree=render();assert.ok(!nodes(tree).some(n=>n.props['aria-label']==='Requested song'));assert.ok(nodes(tree).some(n=>n.type==='h1'&&label(n)==='For approved creators.'));
console.log('PASS uploader request handoff, source link, copy metadata, one-page consent, automatic upload and progress and listener/unsafe-link restrictions');

deps.Upload='upload-icon';deps.X='close-icon';
const component=fs.readFileSync('src/components/upload/UploadBatchProgress.jsx','utf8').replace(/^import[^;]+;/gm,'');
const componentCode=ts.transpileModule(component,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.ESNext}}).outputText;
const {default:BatchProgress}=await import('data:text/javascript;base64,'+Buffer.from('const {'+Object.keys(deps).filter(name=>name!=='UploadBatchProgress').join(',')+'}=globalThis.__spotifyUpload;\n'+componentCode).toString('base64'));
const completed={id:'done',title:'Finished song',status:'done',releaseStatus:'private'};
const failed={id:'failed',title:'Retryable song',status:'ready',error:'Connection lost'};
for (const [pending, status] of [
  [{status:'analyzing',detecting:true},'Reading audio files…'],
  [{status:'ready',detecting:true},'Matching song details…'],
  [{status:'uploading',phase:'verifying'},'Checking for duplicates…'],
  [{status:'uploading',phase:'transferring'},'Uploading audio and artwork…'],
  [{status:'uploading',phase:'saving'},'Saving songs to PUBLIC…'],
]) {
 const live={id:'live',title:'Active song',...pending};
 const waiting=nodes(BatchProgress({items:[completed,failed,live],pending:[live]}));
 assert.equal(waiting.filter(n=>n.props.role==='progressbar').length,1);
 assert.ok(waiting.some(n=>n.props.role==='status'&&label(n)===status));
 assert.ok(!waiting.some(n=>n.type==='li'||n.type==='button'));
}
console.log('PASS one progress bar and real batch phases, clean picker after completion, and batch retry without technical details');
