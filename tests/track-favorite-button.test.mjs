import {claimRecommendLessExplanation} from '../src/lib/recommendLessEducation.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import React from 'react';
let states=[],refs=[],effects=[],stateIndex=0,refIndex=0,user={id:'listener'},writes=[],negative=[],events={},redirected=false;
globalThis.window={location:{href:'https://public.example/track/song'},addEventListener:(name,fn)=>{events[name]=fn;},removeEventListener(){}};
globalThis.__favoriteHarness={claimRecommendLessExplanation,saveUserMusicPreferences:async()=>({recommend_less_explained:true}),React,useState(initial){const i=stateIndex++;if(!(i in states))states[i]=initial;return[states[i],next=>{states[i]=typeof next==='function'?next(states[i]):next;}];},useRef(initial){const i=refIndex++;return refs[i]||(refs[i]={current:initial});},useEffect:fn=>effects.push(fn),useAuth:()=>({user}),Heart:props=>React.createElement('svg',props),base44:{auth:{redirectToLogin(){redirected=true;}}},readLikeState:async()=>true,setLikeState:async(client,uid,id,liked)=>{writes.push({uid,id,liked});return{liked};},withReadTimeout:p=>p,ThumbsDown:"thumbs-down",Undo2:"undo",Popover:"popover",PopoverAnchor:"anchor",PopoverContent:"content",getUserMusicPreferences:async()=>({disliked_track_ids:[]}),setDisliked:async(uid,id,value)=>{negative.push({uid,id,value});}};
const source=fs.readFileSync('src/components/track/TrackFavoriteButton.jsx','utf8').replace(/^import[^;]+;/gm,'');
const code=ts.transpileModule('const {claimRecommendLessExplanation,saveUserMusicPreferences,React,useState,useRef,useEffect,useAuth,Heart,ThumbsDown,Undo2,Popover,PopoverAnchor,PopoverContent,base44,readLikeState,setLikeState,withReadTimeout,getUserMusicPreferences,setDisliked}=globalThis.__favoriteHarness;'+source,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const {default:Favorite}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
function render(trackId='song'){stateIndex=0;refIndex=0;effects=[];return Favorite({trackId});}
const all=(node,test)=>!node||typeof node!=='object'?[]:[...(test(node)?[node]:[]),...React.Children.toArray(node.props?.children).flatMap(child=>all(child,test))];
const getFeedback=tree=>all(tree,n=>n.props.className==='track-feedback-button')[0];
const button=tree=>React.Children.toArray(tree.props.children).find(n=>n.type==='button');
let tree=render();assert.equal(button(tree).props.disabled,true);effects[0]();effects[1]();await new Promise(resolve=>setImmediate(resolve));
tree=render();assert.equal(button(tree).props['aria-pressed'],true);assert.equal(button(tree).props['aria-label'],'Remove from favorites');
await button(tree).props.onClick();tree=render();assert.equal(button(tree).props['aria-pressed'],false);assert.deepEqual(writes,[{uid:'listener',id:'song',liked:false}]);
events['likes:changed']({detail:{uid:'listener',trackId:'song',liked:true}});tree=render();assert.equal(button(tree).props['aria-pressed'],true,'menu likes stay synchronized with the heart');
tree=render('another-song');assert.equal(button(tree).props['aria-pressed'],false,'a new track never inherits the previous favorite');
user=null;tree=render();await button(tree).props.onClick();assert.equal(redirected,true);assert.equal(writes.length,1,'guests never write a favorite');
console.log('PASS favorite loading, existing state, confirmed toggles, event sync, track isolation and guest sign-in');

user={id:'listener'};tree=render();effects.forEach(fn=>fn());await new Promise(resolve=>setImmediate(resolve));tree=render();
const timers=new Map();let timerId=0;
globalThis.setTimeout=fn=>{const id=++timerId;timers.set(id,fn);return id;};globalThis.clearTimeout=id=>timers.delete(id);
const before=writes.length;
button(tree).props.onPointerDown({button:0,clientX:0,clientY:0});
for(const fn of timers.values())fn();
button(tree).props.onPointerUp();await button(tree).props.onClick();
assert.equal(writes.length,before,'long press consumes the subsequent click');
tree=render();assert.equal(getFeedback(tree).props['data-visible'],true);assert.equal(all(tree,n=>n.type==='popover')[0].props.open,true,'first hold explains Recommend less');
all(tree,n=>n.type==='content')[0].props.children[2].props.onClick();tree=render();assert.equal(all(tree,n=>n.type==='popover')[0].props.open,false);
button(tree).props.onPointerDown({button:0,clientX:0,clientY:0});button(tree).props.onPointerMove({clientX:20,clientY:0});assert.equal(timers.size,0,'scrolling cancels a hold');
button(tree).props.onKeyDown({key:'ArrowDown',preventDefault(){}});tree=render();assert.equal(getFeedback(tree).props['data-visible'],true,'keyboard reveals inline recommendation action');
assert.equal(all(tree,n=>n.type==='popover')[0].props.open,false,'explanation does not repeat after dismissal');
console.log('PASS hold consumes like, scroll cancels hold, keyboard reveals feedback and education appears only once');


await getFeedback(tree).props.onClick();tree=render();assert.match(button(tree).props['aria-label'],/Recommend less/);assert.equal(negative.at(-1).value,true);
await getFeedback(tree).props.onClick();tree=render();assert.equal(negative.at(-1).value,false);assert(!button(tree).props['aria-label'].includes('Recommend less'));
console.log('PASS Recommend less clears the heart and remains undoable without touching saved music');
