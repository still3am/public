import {FREE_SOCIAL_CAPTIONS,isFreeSocialCaption} from '../base44/shared/freeSocialCaption.js';
import {mergeUpdateReels,moveInUpdateFeed} from '../src/lib/homeUpdates.js';
import assert from 'node:assert/strict';import fs from 'node:fs';import ts from 'typescript';import * as React from 'react';import {renderToStaticMarkup} from 'react-dom/server';
let states=[],refs=[],stateIndex=0,refIndex=0;let calls=[],navigations=[],user={id:'me'};
const state=initial=>{const i=stateIndex++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return [states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v;}];};
const ref=initial=>{const i=refIndex++;if(!(i in refs))refs[i]={current:initial};return refs[i];};
const reset=(seed=[])=>{states=seed;refs=[];stateIndex=0;refIndex=0;calls=[];navigations=[];};
const render=component=>{stateIndex=0;refIndex=0;return component();};
const nodes=(tree,test)=>!tree||typeof tree!=='object'?[]:[...(test(tree)?[tree]:[]),...React.Children.toArray(tree.type?.name==='ReelOverlay'?[tree.props.info,tree.props.actions]:['ReelSongOptions','ReelDiscussion'].includes(tree.type?.name)?tree.type(tree.props):tree.props?.children).flatMap(c=>nodes(c,test))];
const text=node=>React.Children.toArray(node?.props?.children).map(c=>typeof c==='string'?c:typeof c==='object'?text(c):'').join('');
globalThis.__test={mergeUpdateReels,moveInUpdateFeed,FREE_SOCIAL_CAPTIONS,isFreeSocialCaption,React,state,ref,calls:()=>calls,user:()=>user,nav:p=>navigations.push(p)};
const common=`const {mergeUpdateReels,moveInUpdateFeed,FREE_SOCIAL_CAPTIONS,isFreeSocialCaption}=globalThis.__test;const ReelOverlay=({info,actions})=>globalThis.__test.React.createElement(globalThis.__test.React.Fragment,null,info,actions);const {Suspense}=globalThis.__test.React;const NoteReactions=()=>null,ReelShare=()=>null,ReelDiscussion=({id,open,onClick})=>React.createElement('button',{id,'aria-expanded':!!open,onClick},'Comments'),ReelMenu=({children})=>children,ReelSongOptions=({track,onUse})=>React.createElement(React.Fragment,null,React.createElement('a',{href:'/artist?name='+track.artist},'Explore artist'),React.createElement('button',{className:'moment-use-song',onClick:()=>onUse(track)}));const ShareUpdateChooser=()=>null;const lazy=()=>()=>null,useHomeNotes=()=>({people:[],loading:false}),selectedMomentFirst=rows=>rows;const momentAvailable=post=>!!post,nextMomentDeadline=()=>Infinity,momentPeopleParam=()=>[];const DialogClose=()=>null,X=()=>null;const {React,state:useState,ref:useRef}=globalThis.__test;const useEffect=()=>{},useCallback=fn=>fn;const Link=({to,children,...props})=>React.createElement('a',{href:to,...props},children);const useAuth=()=>({user:globalThis.__test.user()}),useSafety=()=>({blocked:new Set(),reload:async()=>{}}),usePlayer=()=>({pausePlayback:()=>globalThis.__test.calls().push('pause-main')}),useNavigate=()=>globalThis.__test.nav,useCoverUrl=x=>x;const Blank=()=>null;const UserRound=Blank,Disc3=Blank,Bookmark=Blank,Clapperboard=Blank,ExternalLink=Blank,ChevronUp=Blank,ChevronDown=Blank;const Plus=Blank,Heart=Blank,MessageCircle=Blank,Share2=Blank,Music2=Blank,MoreHorizontal=Blank,Trash2=Blank,Flag=Blank,ShieldOff=Blank,ArrowUpRight=Blank,Loader2=Blank,RefreshCw=Blank,ArrowLeft=Blank,Send=Blank,Check=Blank,Camera=Blank,Play=Blank,Pause=Blank,Volume2=Blank,VolumeX=Blank,ChevronLeft=Blank,ChevronRight=Blank;const Dialog=({children})=>React.createElement(React.Fragment,null,children),DialogContent=({children})=>React.createElement('section',null,children),DialogHeader=Dialog,DialogTitle=({children})=>React.createElement('h2',null,children),DialogDescription=({children})=>React.createElement('p',null,children);const Avatar=Blank,ReelAvatar=Blank,LibraryButton=Blank,TrackPickerSheet=Blank,MomentMedia=Blank,MomentComposer=Blank;const momentError=e=>e.message,base44={integrations:{Core:{UploadFile:async({file})=>{globalThis.__test.calls().push(['upload',file]);return {file_url:'https://media.base44.com/upload.jpg'};}}},entities:{Track:{get:async id=>({id,title:'Song',duration_seconds:120})}},functions:{}},setFollowState=async()=>{},shareLink=async()=>'copied',readAllPages=async()=>[];const momentsApi=async(action,data)=>{globalThis.__test.calls().push([action,data]);return {post:{id:'saved-post'},liked:true,like_count:1};};const useParams=()=>({}),useSearchParams=()=>[new URLSearchParams(globalThis.__test.query),()=>{}];`;
const load=async(path,prelude=common)=>{const source=fs.readFileSync(path,'utf8').replace(/^import[^;]+;/gm,'');const js=ts.transpileModule(prelude+source,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;return import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));};
// Component-specific names must not shadow the real component export.
const pagePrelude=common.replace('MomentComposer=Blank','ComposerStub=Blank').replace('const Avatar=Blank,LibraryButton=Blank,TrackPickerSheet=Blank,MomentMedia=Blank,ComposerStub=Blank;','const Avatar=Blank,LibraryButton=Blank,TrackPickerSheet=Blank,MomentMedia=Blank,MomentComposer=Blank;');
const {default:MomentsGate,MomentsExperience:Moments}=await load('src/pages/Moments.jsx',pagePrelude);
for(const who of [null,{id:'listener',role:'user'},{id:'artist',role:'artist'},{id:'me',role:'admin'}]){
 reset();user=who;assert.equal(render(MomentsGate).type,Moments,'public entry opens Moments');assert.equal(calls.length,0);
}
user={id:'me'};
const sample={id:'moment',user_id:'creator',caption:'A <script>moment</script>',media:[{type:'image',url:'https://media.base44.com/p.jpg'}],created_date:'2026-10-18',author:{display_name:'Creator',user_id:'creator',moment_badge:'uploader'},track:{id:'song',title:'My song',artist:'Artist',uploader_id:'artist',cover_art_url:''},like_count:0,liked:false};
reset([[sample],false]);let tree=render(Moments),html=renderToStaticMarkup(tree);assert.match(html,/Discover/);assert.match(html,/Following/);assert.match(html,/Mine/);assert.match(html,/My song/);assert.match(html,/artist\?name=Artist/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);
nodes(tree,n=>n.type==='button'&&n.props.className==='moment-use-song')[0].props.onClick();assert.equal(states[6],true);assert.equal(states[7].id,'song');assert.ok(calls.includes('pause-main'));
reset([[],false]);user=null;tree=render(Moments);nodes(tree,n=>n.type==='button'&&n.props.className==='moment-primary')[0].props.onClick();assert.match(navigations[0],/^\/login\?returnTo=/);assert.equal(states[6],false);user={id:'me'};
reset([[],false]);assert.match(renderToStaticMarkup(render(Moments)),/Every moment starts somewhere/);
globalThis.__test.query='song=a%26b&other=ignore';
reset([[],false,true]);user=null;tree=render(Moments);
assert.doesNotMatch(renderToStaticMarkup(tree), /Every moment starts somewhere/);

nodes(tree,n=>n.type==='button'&&text(n)==='Following')[0].props.onClick();
assert.equal(new URL(navigations[0],'https://example.org').searchParams.get('returnTo'),'/moments?view=following&song=a%26b');
globalThis.__test.query='';user={id:'me'};
assert.match(fs.readFileSync('src/App.jsx','utf8'), /path="\/mfa" element=\{<Mfa/);
const css=fs.readFileSync('src/components/moments/moments.css','utf8');assert.doesNotMatch(css,/scroll-snap|touch-action: *none/);assert.match(fs.readFileSync('src/public-redesign.css','utf8'),/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
// On mobile, opening comments keeps the reel in place and mounts a dismissible dialog.
globalThis.window={matchMedia:()=>({matches:true})};
reset([[sample],false]);tree=render(Moments);
const plus=nodes(tree,n=>n.props['aria-label']==='Share a Note or Moment')[0];
assert.equal(typeof plus.props.onClick,'function');
plus.props.onClick();
assert.equal(nodes(render(Moments),n=>n.props['aria-label']==='Share a Note or Moment')[0].props['aria-expanded'],true);
reset([[sample],false]);tree=render(Moments);
const byline=nodes(tree,n=>n.props.className==='reel-byline')[0];
assert.equal(byline.props.children.props.children,'Creator');
assert.equal(nodes(tree,n=>n.props.person?.moment_badge==='uploader').length,1,'the reel avatar owns the source badge');
nodes(tree,n=>n.type==='button'&&n.props.id==='discussion-trigger-moment')[0].props.onClick();
tree=render(Moments);
assert.equal(nodes(tree,n=>n.props?.className?.split(' ').includes('moment-comments-sheet')).length,1);
const commentsDialog=nodes(tree,n=>n.props?.open===true&&typeof n.props?.onOpenChange==='function')[0];
commentsDialog.props.onOpenChange(false);
assert.equal(states[9].size,0,'dismissing mobile comments leaves no open comment state');
globalThis.window={dispatchEvent(){}};
const composerPrelude="const MomentWaveform=()=>null,ImageIcon=()=>null,LayoutGrid=()=>null,Quote=()=>null,MOMENT_FORMATS=[],momentDraftReady=({style,track,rights,files,excerpt})=>!!track&&rights&&(style==='media'?files>0:style==='lyrics'?!!excerpt:true),PHOTO_AUTOPLAY=[],MOMENT_MEDIA='image/jpeg',MOMENT_PHOTOS=['image/jpeg'],makeMomentCollage=async files=>files[0];"+common.replace(',MomentComposer=Blank','');
const {default:Composer}=await load('src/components/moments/MomentComposer.jsx',composerPrelude);
reset();let completed=null,closed=0;const props={onClose:()=>closed++,onPublished:p=>completed=p};stateIndex=0;refIndex=0;tree=Composer(props);let submit=nodes(tree,n=>n.type==='button'&&n.props.className==='moment-primary')[0];assert.equal(submit.props.disabled,true,'posting requires a song and rights');
const file={name:'photo.jpg',type:'image/jpeg',size:1000};reset([[{file,url:'blob:photo',size:1000,type:'image',duration:0}],{id:'song',title:'Song',duration_seconds:120},'A good day',12,15,.8,0,true,false,false,'','',false,'media']);stateIndex=0;refIndex=0;tree=Composer(props);submit=nodes(tree,n=>n.type==='button'&&n.props.className==='moment-primary')[0];assert.equal(submit.props.disabled,false);await submit.props.onClick();assert.equal(completed.id,'saved-post');const publish=calls.find(x=>x[0]==='publish')[1];assert.equal(publish.clip_start,12);assert.equal(publish.track_id,'song');assert.equal(publish.media[0].url,'https://media.base44.com/upload.jpg');assert.equal(publish.rights_confirmed,true);assert.ok(publish.request_id);assert.equal(states[9],false,'busy state releases after publishing');
reset();stateIndex=0;refIndex=0;tree=Composer(props);states[8]=true;stateIndex=0;refIndex=0;tree=Composer(props);const musicPicker=nodes(tree,n=>n.props?.title==='Find your soundtrack.')[0];await musicPicker.props.onToggle('catalog-song',{id:'catalog-song',title:'Catalog title',duration_seconds:120});assert.equal(states[1].title,'Catalog title','choosing catalog music uses its metadata without requiring a signed audio lookup');assert.equal(states[8],false,'choosing a song returns to the composer');
console.log('PASS Moments feed rendering, creator/song links, escaped captions, reuse song, guest sign-in, empty state, scrolling layout, publishing requirements and actual upload/publish handler');
