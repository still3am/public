import fs from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import ts from 'typescript';
const nodes=node=>!React.isValidElement(node)?[]:[node,...React.Children.toArray(node.props.children).flatMap(nodes)];
const icon=()=>null;
const flush=async()=>{for(let i=0;i<5;i++)await Promise.resolve();};
globalThis.window=new EventTarget();
function harness(path,env){
 let state=[],refs=[],effects=[],si=0,ri=0,ei=0,pending=[];
 const hooks={useState(init){const i=si++;if(!(i in state))state[i]=typeof init==='function'?init():init;return [state[i],next=>state[i]=typeof next==='function'?next(state[i]):next];},useRef(init){const i=ri++;return refs[i]??(refs[i]={current:init});},useEffect(fn,deps){const i=ei++,old=effects[i];if(!old||deps.some((v,j)=>v!==old.deps[j]))pending.push(()=>{old?.cleanup?.();effects[i]={deps,cleanup:fn()};});},useDeferredValue:v=>v};
 const code=ts.transpileModule(fs.readFileSync(path,'utf8').replace(/^import[^;]+;/gm,''),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}},deps={...hooks,React,AutoRecover:icon,Check:icon,Music2:icon,Search:icon,Play:icon,Pause:icon,X:icon,ArrowRight:icon,GripVertical:icon,Plus:icon,ArrowLeftRight:icon,Image:icon,useCoverUrl:()=>'',useLongPressMenu:()=>({ref:{current:null},handlers:{},signal:0,consumeLongPress:()=>false}),HoverTrackMenu:'menu',TrackPickerSheet:'picker',HomeSpotlight:'carousel',DragDropContext:'dnd',Droppable:'droppable',Draggable:'draggable',Link:'a',ArtistLinks:icon,withReadTimeout:p=>p,...env};
 new Function('module','exports',...Object.keys(deps),code)(mod,mod.exports,...Object.values(deps));
 return {render(props){si=ri=ei=0;pending=[];const value=mod.exports.default(props);pending.forEach(f=>f());return value;},state};
}
test('replacement picker disables existing rotation songs and never closes silently',async()=>{
 const blocked=new Set(),tracks=[{id:'a',title:'Saved A'},{id:'b',title:'Saved B'},{id:'c',title:'New C'}];let selected=[],closed=0;
 const h=harness('src/components/profile/TrackPickerSheet.jsx',{useAuth:()=>({user:{id:'owner'}}),useSafety:()=>({blocked}),useLibrary:()=>({ids:new Set()}),usePagedTrackPicker:()=>({rows:tracks,loading:false,error:'',hasMore:false}),useNotePreview:()=>({}),MOMENT_PREVIEW_SECONDS:30,Dialog:'dialog',DialogContent:'section',DialogHeader:'header',DialogTitle:'h2',DialogDescription:'p'});
 const tree=h.render({title:'Replace',excludedIds:['a','b'],selectedIds:[],max:1,onToggle:id=>selected.push(id),onClose:()=>closed++});
 const rows=nodes(tree).filter(n=>n.type==='button'&&n.props.className?.includes('profile-picker-row'));
 assert.equal(rows.length,3);assert.equal(rows[0].props.disabled,true);assert.equal(rows[1].props.disabled,true);assert.equal(rows[2].props.disabled,false);
 await rows[0].props.onClick();assert.equal(closed,0);assert.deepEqual(selected,[]);
 assert(nodes(rows[0]).some(n=>n.props.children==='Already in your Top 8'));
 await rows[2].props.onClick();assert.deepEqual(selected,['c']);
});
test('Top 8 replacement opens a distinct picker and changes exactly the chosen slot',async()=>{
 const blocked=new Set(),tracks=[{id:'a',title:'Song A'},{id:'b',title:'Song B'}],changes=[];
 const h=harness('src/components/profile/TopTracks.jsx',{useAuth:()=>({user:{id:'owner'}}),useSafety:()=>({blocked}),usePlayer:()=>({}),readPublishedProfileTracks:async()=>tracks,reorderTopTracks:x=>x});
 const props={trackIds:['a','b'],editMode:true,onChange:ids=>changes.push(ids),label:'Rotation'};
 h.render(props);await flush();let tree=h.render(props);
 const droppable=nodes(tree).find(n=>n.type==='droppable'),list=droppable.props.children({innerRef:null,droppableProps:{},placeholder:null});
 const first=nodes(list).find(n=>n.type==='draggable');const row=first.props.children({innerRef:null,draggableProps:{},dragHandleProps:{}});
 nodes(row).find(n=>n.props['aria-label']==='Replace Song A').props.onClick();tree=h.render(props);
 const picker=nodes(tree).find(n=>n.type==='picker');assert.deepEqual(picker.props.selectedIds,[]);assert.deepEqual(picker.props.excludedIds,['a','b']);
 assert.throws(()=>picker.props.onToggle('b'),/different song/);picker.props.onToggle('c');assert.deepEqual(changes,[['c','b']]);
});
test('saved but unavailable profile song remains manageable and is never leaked to visitors',async()=>{
 const blocked=new Set(),changes=[];const h=harness('src/components/profile/ProfileSong.jsx',{useAuth:()=>({user:{id:'owner'}}),useSafety:()=>({blocked}),useNotePreview:()=>({}),readPublishedProfileTracks:async()=>[{id:'wrong',title:'Wrong private detail'}]});
 const props={trackId:'saved',editMode:true,onChange:x=>changes.push(x)};
 let tree=h.render(props);let retained=nodes(tree).find(n=>n.type?.name==='RetainedSong');assert(retained.props.pending);
 await flush();tree=h.render(props);retained=nodes(tree).find(n=>n.type?.name==='RetainedSong');assert.equal(retained.props.pending,false);
 const row=retained.type(retained.props);assert(nodes(row).some(n=>n.props.children==='Details unavailable. Your selection is unchanged.'));
 nodes(row).find(n=>n.props['aria-label']==='Remove profile song').props.onClick();assert.deepEqual(changes,['']);
 assert.equal(h.render({...props,editMode:false}),null,'missing/unauthorized tracks do not appear for visitors');
});
test('selected card state is passed to custom profile artwork and menu keyboard focus',()=>{
 const source=fs.readFileSync('src/components/HomeSpotlight.jsx','utf8');
 assert.match(source,/renderCover\(item, \(\) => setSelectedId\(item.id\), index===active\)/);
 const profile=fs.readFileSync('src/components/profile/TopTracks.jsx','utf8');
 assert.match(profile,/tabIndex=\{selected\?0:-1\}/);assert.match(profile,/triggerTabIndex=\{selected\?0:-1\}/);
 const menu=fs.readFileSync('src/components/track/HoverTrackMenu.jsx','utf8');
 assert.match(menu,/triggerTabIndex=\{triggerTabIndex\}/);
});
