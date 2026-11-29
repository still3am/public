import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import * as React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
globalThis.__React=React;
globalThis.__playlist={id:'p1',creator_id:'owner',name:'Night drive',is_public:true,track_ids:['a','b']};
globalThis.__tracks=[{id:'a',title:'First song',artist:'One',duration_seconds:120},{id:'b',title:'Second song',artist:'Two',duration_seconds:180}];
const source=fs.readFileSync('src/pages/PlaylistDetail.jsx','utf8').replace(/^import[^;]+;/gm,'')
 .replace('[playlist, setPlaylist] = useState(null)','[playlist, setPlaylist] = useState(globalThis.__playlist)')
 .replace('[loading, setLoading] = useState(true)','[loading, setLoading] = useState(false)')
 .replace('[tracks, setTracks] = useState([])','[tracks, setTracks] = useState(globalThis.__tracks)')
 .replace('[managing, setManaging] = useState(false)','[managing, setManaging] = useState(globalThis.__managing||false)')
 .replace("[query, setQuery] = useState('')","[query, setQuery] = useState(globalThis.__query||'')")
 .replace('[error, setError] = useState(false)','[error, setError] = useState(globalThis.__error||false)')
 .replace('[tracks,setTracks]=useState([])','[tracks,setTracks]=useState(globalThis.__tracks)')
 .replace('[managing,setManaging]=useState(false)','[managing,setManaging]=useState(globalThis.__managing||false)')
 .replace("[query,setQuery]=useState('')","[query,setQuery]=useState(globalThis.__query||'')")
 .replace('[loadedScope, setLoadedScope] = useState(null)', '[loadedScope, setLoadedScope] = useState(globalThis.__loadedScope ?? JSON.stringify([user?.id, id]))')
 .replace('[error,setError]=useState(false)','[error,setError]=useState(globalThis.__error||false)');
const stubs=`
const React=globalThis.__React;
const {useState,useEffect,useMemo,useCallback,useRef}=React;
const useParams=()=>({id:globalThis.__route||'p1'}),useNavigate=()=>()=>{},useAuth=()=>({user:{id:globalThis.__viewer||'owner'}}),usePlayer=()=>globalThis.__player||({}),useToast=()=>({toast(){}}),useCoverUrl=v=>v;
const base44={},readAllPages=()=>{},shareLink=()=>{},removePlaylistTracks=()=>{},reorderPlaylistTracks=()=>{},movePlaylistTrack=()=>{},shufflePlaylist=v=>v;
const getUsersByIds=()=>Promise.resolve([]),Link=({to,children,...rest})=>React.createElement('a',{href:to,...rest},children);
const flowTheme=()=>({}),PlaylistArtwork=({name,cover,collage,seed})=>React.createElement('div',{className:'pl-art'+(cover?'':' is-flow'),'data-collage':(collage||[]).length,'data-seed':seed,'aria-label':name+' playlist artwork'});
const GripVertical=()=>null,Users=GripVertical;
const DragDropContext=({children})=>children,Droppable=({children})=>children({innerRef(){},droppableProps:{},placeholder:null}),Draggable=({children})=>children({innerRef(){},draggableProps:{style:{}},dragHandleProps:{role:'button',tabIndex:0}},{isDragging:false});
const Play=()=>null,Pause=Play,Shuffle=Play,Plus=Play,Pencil=Play,Trash2=Play,Share2=Play,ListMusic=Play,Search=Play,ArrowUp=Play,ArrowDown=Play,X=Play,Check=Play,Loader2=Play,ImagePlus=Play,ChevronLeft=Play,MoreHorizontal=Play,Copy=Play;
const useReleaseTheme=()=>({}),ReleaseAtmosphere=()=>null,PlaylistCollaborators=()=>null,PlaylistActionsSheet=()=>null,AddToPlaylistPicker=()=>null,EmptyState=({title})=>React.createElement('p',null,title),LoadError=()=>React.createElement('p',null,'Retry loading');
const TrackRow=({track,queue,queueIndex})=>{globalThis.__rows.push({id:track.id,queue:queue.map(t=>t.id),queueIndex});return React.createElement('p',null,track.title);};
`;
const code=ts.transpileModule(stubs+source,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const ui=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
function render(){globalThis.__rows=[];return renderToStaticMarkup(React.createElement(ui.default));}
let html=render();
assert.match(html,/Night drive/);assert.match(html,/>Songs</);assert.doesNotMatch(html,/Invite collaborators|playlist-collaboration/,'collaboration controls stay in the options menu');
assert.doesNotMatch(html,/aria-label="Select First song"|Move First song|Remove First song|Select visible/);
assert.match(html,/aria-label="More playlist options"/,'the overflow sits beside play and shuffle');
assert.match(html,/aria-label="Shuffle playlist"/);
globalThis.__managing=true;html=render();
assert.match(html,/aria-label="Select First song"/);assert.match(html,/Reorder First song/);assert.doesNotMatch(html,/Move First song up|Move First song down/);assert.match(html,/Remove First song from playlist/);assert.match(html,/Select visible/);
globalThis.__viewer='visitor';html=render();
assert.doesNotMatch(html,/aria-label="Select First song"|Move First song|Remove First song|Edit songs/);
assert.match(html,/Save playlist to library/);
globalThis.__loadedScope=JSON.stringify(['owner','p1']);
assert.doesNotMatch(render(),/Night drive/,'switching accounts hides the prior playlist while rechecking access');
delete globalThis.__loadedScope;
globalThis.__viewer='owner';globalThis.__managing=false;globalThis.__query='Second';html=render();
assert.doesNotMatch(html,/First song/);assert.match(html,/Second song/);
assert.deepEqual(globalThis.__rows,[{id:'b',queue:['a','b'],queueIndex:1}],'search keeps the original playback queue and song position');
globalThis.__route='p2';globalThis.__error=true;html=render();
assert.match(html,/Retry loading/);assert.doesNotMatch(html,/Night drive/);
globalThis.__route='p1';globalThis.__error=false;globalThis.__query='';
globalThis.__player={queue:globalThis.__tracks,currentTrack:globalThis.__tracks[0],isPlaying:true};
html=render();assert.match(html,/aria-label="Pause Night drive"/);assert.match(html,/data-current="true"/);
globalThis.__player.isPlaying=false;assert.match(render(),/aria-label="Resume Night drive"/);
globalThis.__player.queue=[globalThis.__tracks[0]];assert.match(render(),/aria-label="Play Night drive"/,'a different queue must not show playlist pause');
globalThis.__tracks=[1,2,3,4].map(n=>({id:'t'+n,title:'Song '+n,cover_art_url:'https://example.test/'+n+'.jpg'}));
html=render();assert.match(html,/data-collage="4"/,'four song covers make a collage');assert.match(html,/data-seed="p1"/,'FLOW artwork is seeded from the playlist');
globalThis.__playlist.cover_art_url='https://example.test/custom.jpg';assert.match(render(),/data-collage="0"/,'custom artwork takes priority');
globalThis.__playlist.cover_art_url='';globalThis.__tracks=[];html=render();assert.match(html,/Add your first songs/);
globalThis.__viewer='visitor';assert.doesNotMatch(render(),/Add your first songs/);
// The saved playlist detail page owns its redesign: charcoal page, glass controls,
// one songs section, and no leftover stylesheet for the old layout.
const css=fs.readFileSync('src/components/playlist/playlist-detail.css','utf8');
assert.match(css,/\.pl-page\{/);assert.match(css,/\.pl-glass\{/);assert.match(css,/\.pl-play\{/);
assert.match(css,/@media\(max-width:767px\)/,'mobile stacks the hero');
assert.ok(!fs.existsSync('src/components/playlist/playlist-release.css'),'the replaced stylesheet is gone');
assert.ok(!source.includes('playlist-release.css'));
console.log('PASS compact listening, ownership, search mapping, route recovery, player state, collage/FLOW artwork, empty actions and page styling');