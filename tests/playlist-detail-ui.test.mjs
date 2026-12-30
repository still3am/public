import './brand-fixture.mjs';
import * as presentation from '../src/lib/playlistPresentation.js';
globalThis.__playlistPresentation=presentation;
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
 .replace('[editing, setEditing] = useState(false)','[editing, setEditing] = useState(globalThis.__editing || false)')
 .replace('[selecting, setSelecting] = useState(false)','[selecting, setSelecting] = useState(globalThis.__selecting || false)')
 .replace('[discarding, setDiscarding] = useState(false)','[discarding, setDiscarding] = useState(globalThis.__discarding || false)')
 .replace("{ name: '', description: '', is_public: true }","globalThis.__form || { name: '', description: '', is_public: true }")
 .replace('[pendingRemoval, setPendingRemoval] = useState(null)','[pendingRemoval, setPendingRemoval] = useState(globalThis.__pendingRemoval || null)')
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
const {playlistSummary,playlistView,playlistQueueMatches}=globalThis.__playlistPresentation;
const {useState,useEffect,useMemo,useCallback,useRef}=React;
const isDevicePlaylistId=()=>false,deviceAccountActive=()=>true,useSafety=()=>({blocked:new Set()}),useDevicePlaylistCover=()=>"",DEVICE_PLAYLIST_SIGNAL="device-playlists:change";
const useParams=()=>({id:globalThis.__route||'p1'}),useNavigate=()=>()=>{},useAuth=()=>({user:{id:globalThis.__viewer||'owner'}}),usePlayer=()=>globalThis.__player||({}),useToast=()=>({toast(){}}),useCoverUrl=v=>v;
const base44={},readAllPages=()=>{},shareLink=()=>{},removePlaylistTracks=()=>{},reorderPlaylistTracks=()=>{},movePlaylistTrack=()=>{},movePlaylistSong=()=>{},shufflePlaylist=v=>v;
const getUsersByIds=()=>Promise.resolve([]),Link=({to,children,...rest})=>React.createElement('a',{href:to,...rest},children);
const ArtworkViewer=({cover,tracks})=>cover||tracks?.some(t=>t.cover_art_url)?React.createElement("button",{"aria-label":"View artwork"}):null;
const PlaylistArtwork=({name,cover,collage})=>React.createElement('div',{className:'pl-art'+(cover?'':' is-flow'),'data-collage':(collage||[]).length,'aria-label':name+' playlist artwork'});
const GripVertical=()=>null,Users=GripVertical;
const Dialog=({children})=>children,DialogContent=({children})=>React.createElement('div',{role:'dialog'},children),DialogTitle=({children})=>React.createElement('h2',null,children),DialogDescription=({children})=>React.createElement('p',null,children);
const DropdownMenu=({children})=>children,DropdownMenuTrigger=({children})=>children,DropdownMenuContent=({children})=>children,DropdownMenuItem=({children})=>React.createElement('div',null,children),formatTime=seconds=>Math.floor(seconds/60)+':00';
const DragDropContext=({children})=>children,Droppable=({children})=>children({innerRef(){},droppableProps:{},placeholder:null}),Draggable=({children,isDragDisabled})=>children({innerRef(){},draggableProps:{style:{}},dragHandleProps:isDragDisabled?null:{role:'button',tabIndex:0}},{isDragging:false});
const ReleaseLoading=()=>null;const Play=()=>null,Pause=Play,Shuffle=Play,Plus=Play,Pencil=Play,Trash2=Play,Share2=Play,ListMusic=Play,Search=Play,ArrowUp=Play,ArrowDown=Play,X=Play,Check=Play,Loader2=Play,ImagePlus=Play,ChevronLeft=Play,MoreHorizontal=Play,Copy=Play;
const MotionGradient=()=>React.createElement('div',{'data-flow':true}),PlaylistCollaborators=()=>null,PlaylistActionsSheet=()=>null,AddToPlaylistPicker=()=>null,EmptyState=({title})=>React.createElement('p',null,title),LoadError=()=>React.createElement('p',null,'Retry loading');
const TrackRow=({track,queue,queueIndex})=>{globalThis.__rows.push({id:track.id,queue:queue.map(t=>t.id),queueIndex});return React.createElement('p',null,track.title);};
`;
const code=ts.transpileModule(stubs+source,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const ui=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
function render(){globalThis.__rows=[];return renderToStaticMarkup(React.createElement(ui.default));}
let html=render();
assert.match(html,/Night drive/);assert.match(html,/>Songs</);assert.doesNotMatch(html,/Invite collaborators|playlist-collaboration/,'collaboration controls stay in the options menu');
assert.doesNotMatch(html,/aria-label="Select First song"|Move First song|Remove First song|Select visible/);
assert.match(html,/class="release-header release-header-full"/);
const toolbar = html.slice(html.indexOf('class="release-toolbar"'), html.indexOf('class="release-art'));
assert.match(toolbar,/aria-label="More playlist options"/);
assert.match(toolbar,/aria-label="Share playlist"/);
assert.match(toolbar,/aria-label="Add songs to playlist"/);
assert.match(html,/class="release-play-controls".*>Shuffle<\//);
assert.match(html,/aria-label="Shuffle playlist"/);
globalThis.__managing=true;html=render();
assert.match(html,/class="queue-drag-handle" aria-label="Reorder First song"/);
assert.match(html,/Options for First song/);
assert.match(html,/class="queue-track-duration">2:00/);
assert.doesNotMatch(html,/aria-label="Select First song"|Select visible/);
globalThis.__selecting=true;
const selectionHtml=render();
assert.match(selectionHtml,/aria-label="Select First song"/);
assert.match(selectionHtml,/Select visible/);
assert.doesNotMatch(selectionHtml,/Reorder First song|Options for First song/);
delete globalThis.__selecting;
globalThis.__query='First';
assert.doesNotMatch(render(),/Reorder First song/,'drag targets are disabled during search');
globalThis.__query='';
assert.match(html,/aria-label="Find songs in playlist"/);
assert.match(html,/>Add songs</);
assert.match(html,/>Done</);
assert.doesNotMatch(html,/release-header-full|Shuffle playlist|About this playlist/);
globalThis.__pendingRemoval=['a','b'];
assert.match(render(),/Remove 2 songs\?/);
delete globalThis.__pendingRemoval;
globalThis.__managing=false;
globalThis.__editing=true;
globalThis.__form={name:'Night drive',description:'',is_public:true};
html=render();
assert.match(html,/role="dialog"><form class="pl-details-form"/);
assert.match(html,/Edit playlist details/);
assert.match(html,/Playlist name/);
assert.match(html,/type="radio" name="playlist-visibility"/);
assert.match(html,/<button type="submit"[^>]*disabled="">Save changes</);
globalThis.__form={...globalThis.__form,description:'New description'};
assert.doesNotMatch(render(),/<button type="submit"[^>]*disabled="">Save changes</);
globalThis.__discarding=true;
assert.match(render(),/Discard unsaved changes/);
assert.match(render(),/Keep editing/);
delete globalThis.__discarding;
delete globalThis.__form;
assert.match(html,/class="release-header release-header-full"/,'the details dialog leaves the hero in viewing mode');
globalThis.__viewer='visitor';
assert.doesNotMatch(render(),/class="pl-details-form"/);
delete globalThis.__editing;
globalThis.__managing=true;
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
globalThis.__player.queue=[...globalThis.__tracks].reverse();assert.match(render(),/aria-label="Resume Night drive"/,'shuffled continuation belongs to playlist');
globalThis.__tracks[1].duration_seconds=0;assert.match(render(),/2 songs · 2 min known/,'partial runtime metadata is qualified');
globalThis.__tracks[1].duration_seconds=180;
globalThis.__player.queue=[globalThis.__tracks[0]];assert.match(render(),/aria-label="Play Night drive"/,'a different queue must not show playlist pause');
globalThis.__tracks=[1,2,3,4].map(n=>({id:'t'+n,title:'Song '+n,cover_art_url:'https://example.test/'+n+'.jpg'}));
html=render();assert.match(html,/data-collage="4"/,'four song covers make a collage');assert.match(html,/aria-label="Night drive playlist artwork"/,'the artwork keeps its place without a cover');
globalThis.__playlist.cover_art_url='https://example.test/custom.jpg';assert.match(render(),/data-collage="0"/,'custom artwork takes priority');
globalThis.__playlist.flow_colors=['#000','#888','#fff'];
assert.match(render(),/data-flow="true"/,'saved Flow fills the hero');
delete globalThis.__playlist.flow_colors;
globalThis.__playlist.description='A late-night playlist';
html=render();assert.match(html,/About this playlist/);assert.match(html,/A late-night playlist/);
globalThis.__playlist.cover_art_url='';globalThis.__tracks=[];html=render();assert.match(html,/Add your first songs/);
globalThis.__viewer='visitor';assert.doesNotMatch(render(),/Add your first songs/);
// Saved and generated playlists use the track hero and a shared song list.
const css=fs.readFileSync('src/components/playlist/playlist-detail.css','utf8');
const trackCss=fs.readFileSync('src/pages/track-editorial.css','utf8');
const generated=fs.readFileSync('src/components/home/MadeForYou.jsx','utf8');
assert.match(css,/\.pl-body\{[^}]*max-width:1120px/);
assert.match(trackCss,/\.release-header-full\{[^}]*width:calc\(100% \+ 2 \* var\(--app-gutter\)\)/);
assert.match(generated,/if \(!isRecap\)[\s\S]*?playlist-release-page[\s\S]*?<MotionGradient colors=\{mix.palette\}[\s\S]*?release-play-controls/);
assert.match(generated,/return <div className="release-page personal-mix-page personal-mix-immersive/);
console.log('PASS shared release layout, ownership, search mapping, route recovery, player state, collage and Flow artwork, empty actions and page styling');
