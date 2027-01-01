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
const noteChoice=(uid,owner,key,emoji)=>requestPublicNote(base44,emoji===undefined?'noteReactions':'reactNote',emoji===undefined?[owner,key]:[owner,key,emoji]);
const EmojiGlobe="emoji-globe",rememberEmoji=()=>{},SmilePlus="smile",Loader2="spinner";
const Sheet={Root:"root",Portal:"portal",Overlay:"overlay",Content:"content",Title:"title",Description:"description",Close:"close"},publishStickers=()=>{},AutoRecover="recover";
const ReelHeart="reel-heart",PopoverAnchor="popover-anchor",Popover="popover",PopoverContent="popover-content",PopoverTrigger="popover-trigger",Dialog="dialog",DialogContent="dialog-content",DialogHeader="dialog-header",DialogTitle="dialog-title",DialogDescription="dialog-description";
`;
const sharedArc=fs.readFileSync('src/components/profile/ReactionArc.jsx','utf8').replace(/^import[^;]+;/gm,'').replace('export default function ReactionArc','function ReactionArc');
const source=sharedArc+'\n'+fs.readFileSync('src/components/profile/NoteReactions.jsx','utf8').replace(/^import[^;]+;/gm,'');
const code=ts.transpileModule(stubs+source,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const Component=(await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default;
const find=(node,test)=>!node||typeof node!=='object'?[]:[...(test(node)?[node]:[]),...React.Children.toArray(node.props?.children).flatMap(n=>find(n,test))];
const note={id:'note',expires_at:new Date(Date.now()+60000).toISOString()};
const render=(data,canReact=true)=>{slot=0;state=[data,false,false,'',false];return Component({profileId:'owner',note,canReact});};
let tree=render({counts:[],mine:'',total:0});
await find(tree,n=>n.props?.['aria-label']==='React 🔥')[0].props.onClick();
assert.equal(requests[0].args[2],'🔥');assert.equal(state[0].mine,'🔥');
tree=render(reply);const original=reply;reply={counts:[],mine:"",total:0};
await find(tree,n=>n.props?.['aria-label']==='React 🔥')[0].props.onClick();
assert.equal(requests.at(-1).args[2],'','tapping selected reaction removes it');
assert.equal(state[0].mine,"");const confirmed=original;reply=Error('offline');tree=render(confirmed);
await find(tree,n=>n.props?.['aria-label']==='React ❤️')[0].props.onClick();
assert.equal(state[0],confirmed,'failed write preserves confirmed reaction');assert.match(state[3],/Couldn’t save/);
let finish;reply=confirmed;requests=[];
globalThis.__noteRequest=(_client,action,args)=>{requests.push({action,args});return new Promise(resolve=>finish=resolve);};
tree=render(confirmed);const button=find(tree,n=>n.props?.['aria-label']==='React ❤️')[0];
const pending=button.props.onClick();await button.props.onClick();assert.equal(requests.length,1);finish({counts:[{emoji:"❤️",count:1}],mine:"❤️",total:1});await pending;
tree=render(confirmed,false);assert.equal(find(tree,n=>n.props?.className==='public-note-reaction-quick').length,0,'owner sees counts without self-reaction controls');
console.log('PASS reaction UI persists selection, removes selected emoji, keeps confirmed state on failure, prevents duplicate writes and separates owner controls');

state=[{counts:[],mine:'',total:0},false,false,'',false,false];slot=0;
tree=Component({profileId:'owner',note,canReact:true,corner:true,compact:true});
find(tree,n=>n.props?.['aria-label']==='React to note')[0].props.onClick();
assert.equal(state[5],true);
find(tree,n=>n.type==='button'&&n.props?.['aria-expanded']===false&&!n.props['aria-label'])[0].props.onClick();
assert.equal(state[4],true);
assert.equal(state[5],true);
slot=0;tree=Component({profileId:'owner',note,canReact:true,corner:true,compact:true});
assert.equal(find(tree,n=>n.type==='emoji-globe').length,1);
console.log('PASS arc and searchable picker share one dialog');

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
const failedTray=find(tree,n=>n.props?.['aria-label']==='Choose a reaction')[0];
assert.equal(find(failedTray,n=>n.props?.role==='alert').length,1);
assert.equal(find(failedTray,n=>n.type?.name==='ReactionArc')[0].props.disabled,undefined);
console.log('PASS the reaction arc remains available after a failed load');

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

assert.match(fs.readFileSync('src/components/profile/note-reel-reactions.css','utf8'),/scroll-snap-type:x mandatory/);
