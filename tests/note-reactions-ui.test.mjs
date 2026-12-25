import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import * as React from 'react';
globalThis.__react=React;
let state=[],slot=0,effects=[],requests=[],reply={counts:[{emoji:'🔥',count:1}],mine:'🔥',total:1};
globalThis.__reactionEffect=(fn,deps)=>effects.push({fn,deps});
globalThis.__noteState=initial=>{const i=slot++;return [i in state?state[i]:initial,value=>{state[i]=typeof value==='function'?value(state[i]):value;}];};
globalThis.__noteRequest=async(_client,action,args)=>{requests.push({action,args});if(reply instanceof Error)throw reply;return reply;};
const stubs=`
const React=globalThis.__react,useState=globalThis.__noteState,useRef=value=>({current:value}),useEffect=globalThis.__reactionEffect;
const useAuth=()=>({user:{id:'viewer'}}),base44={},requestPublicNote=(...args)=>globalThis.__noteRequest(...args);
const NoteEmojiPicker="emoji-picker",SmilePlus="smile",Loader2="spinner";
const ReelHeart="reel-heart",PopoverAnchor="popover-anchor",Popover="popover",PopoverContent="popover-content",PopoverTrigger="popover-trigger",Dialog="dialog",DialogContent="dialog-content",DialogHeader="dialog-header",DialogTitle="dialog-title",DialogDescription="dialog-description";
`;
const source=fs.readFileSync('src/components/profile/NoteReactions.jsx','utf8').replace(/^import[^;]+;/gm,'');
const code=ts.transpileModule(stubs+source,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const Component=(await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default;
const find=(node,test)=>!node||typeof node!=='object'?[]:[...(test(node)?[node]:[]),...React.Children.toArray(node.props?.children).flatMap(n=>find(n,test))];
const note={id:'note',expires_at:new Date(Date.now()+60000).toISOString()};
const render=(data,canReact=true)=>{slot=0;state=[data,false,false,'',false];return Component({profileId:'owner',note,canReact});};
let tree=render({counts:[],mine:'',total:0});
await find(tree,n=>n.props?.['aria-label']==='React 🔥')[0].props.onClick();
assert.equal(requests[0].args[2],'🔥');assert.equal(state[0].mine,'🔥');
tree=render(reply);
await find(tree,n=>n.props?.['aria-label']==='React 🔥')[0].props.onClick();
assert.equal(requests.at(-1).args[2],'','tapping selected reaction removes it');
const confirmed=reply;reply=Error('offline');tree=render(confirmed);
await find(tree,n=>n.props?.['aria-label']==='React ❤️')[0].props.onClick();
assert.equal(state[0],confirmed,'failed write preserves confirmed reaction');assert.match(state[3],/Couldn’t save/);
let finish;reply=confirmed;requests=[];
globalThis.__noteRequest=(_client,action,args)=>{requests.push({action,args});return new Promise(resolve=>finish=resolve);};
tree=render(confirmed);const button=find(tree,n=>n.props?.['aria-label']==='React ❤️')[0];
const pending=button.props.onClick();await button.props.onClick();assert.equal(requests.length,1);finish(confirmed);await pending;
tree=render(confirmed,false);assert.equal(find(tree,n=>n.props?.className==='public-note-reaction-quick').length,0,'owner sees counts without self-reaction controls');
console.log('PASS reaction UI persists selection, removes selected emoji, keeps confirmed state on failure, prevents duplicate writes and separates owner controls');

state=[{counts:[],mine:'',total:0},false,false,'',false,false];slot=0;
tree=Component({profileId:'owner',note,canReact:true,corner:true,compact:true});
assert.equal(find(tree,n=>n.props?.['aria-label']==='Quick note reactions').length,1);
assert.equal(find(tree,n=>n.props?.['aria-label']==='Choose a reaction').length,0,'no tall anchor popup in a reel');
find(tree,n=>n.props?.['aria-label']==='More reaction emojis')[0].props.onClick();
assert.equal(state[5],false,'opening the full picker closes the compact tray');
assert.equal(state[4],true,'the full picker opens separately');
console.log('PASS compact Note reactions and explicit More picker');

state=[confirmed,false,false,'',false,false];slot=0;
tree=Component({profileId:'owner',note,canReact:true,corner:true,compact:true,reel:true});
const heart=find(tree,n=>n.type==='reel-heart')[0];
assert.equal(heart.props.count,1,'the reel count includes emoji reactions');
assert.equal(heart.props.reaction,'🔥');
assert.equal(typeof heart.props.onHold,'function');
assert.equal(heart.props.liked,false);

state=[{counts:[],mine:'',total:0},false,false,'Couldn’t load reactions.',false,true];slot=0;
tree=Component({profileId:'owner',note,canReact:true,corner:true,compact:true,reel:true});
assert.equal(find(tree,n=>n.type==='reel-heart')[0].props.count,'–','a failed load does not show a false zero');
assert.equal(find(tree,n=>n.props?.className==='note-reaction-retry-icon').length,0);
const failedTray=find(tree,n=>n.props?.['aria-label']==='Quick note reactions')[0];
assert.equal(find(failedTray,n=>n.type==='button'&&n.props.children==='Retry').length,1);
assert.equal(find(failedTray,n=>n.props?.['aria-label']==='React ❤️').length,0,'wait for confirmed reaction state before submitting');
console.log('PASS failed Note reactions retry in the tray without covering artwork');

let sent=[];
function externalHeart(mine,{canReact=true,active=true,moment=true}={}){
 effects=[];slot=0;state=[{counts:[],mine,total:mine?1:0},false,false,'',false,false];
 Component({profileId:'owner',note,canReact,active,reel:true,heartRequest:77,
  moment:moment?{id:'moment',reactions:{mine,counts:[],total:mine?1:0}}:undefined,
  onMomentReact:emoji=>sent.push(emoji)});
 effects.find(({deps})=>deps?.[3]===77).fn();
}
externalHeart('');
externalHeart('❤️');
externalHeart('',{canReact:false});
externalHeart('',{active:false});
assert.deepEqual(sent,['❤️'],'double tap adds a heart once, and never unlikes or permits self-likes');
requests=[];
globalThis.__noteRequest=async(_client,action,args)=>{requests.push({action,args});return {mine:'❤️',counts:[{emoji:'❤️',count:1}],total:1};};
externalHeart('🔥',{moment:false});
await Promise.resolve();
assert.deepEqual(requests[0],{action:'reactNote',args:['owner',JSON.stringify([note.id,note.expires_at]),'❤️']});
console.log('PASS double tap uses the same Moment and Note reactions without toggling off a heart');

// The nested profile popup must be above the parent dialog's overlay/content.
state=[confirmed,false,false,'',true,false];slot=0;
tree=Component({profileId:'owner',note,canReact:true,corner:true});
assert.match(find(tree,n=>n.props?.['aria-label']==='Choose a reaction')[0].props.className,/z-\[96\]/);
const overlayCss=fs.readFileSync('src/components/profile/notes-studio.css','utf8');
assert.match(overlayCss,/data-radix-popper-content-wrapper.*note-viewer-reaction-picker.*z-index:96!important/);
console.log('PASS nested reaction picker stacking above parent dialog');
