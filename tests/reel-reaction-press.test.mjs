import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import React from 'react';
import {startReactionPress} from '../src/lib/reactionPress.js';

let task, opened=0;
const timers={setTimeout(fn,delay){assert.equal(delay,450);task=fn;return 1;},clearTimeout(){task=null;}};
let hold=startReactionPress({pointerId:1,clientX:30,clientY:50},()=>opened++,timers);
hold.move({pointerId:1,clientX:33,clientY:71});assert.equal(task,null,'swiping never opens the tray');
hold=startReactionPress({pointerId:1,clientX:30,clientY:50},()=>opened++,timers);
hold.cancel();assert.equal(task,null,'releasing before threshold leaves an ordinary tap');
hold=startReactionPress({pointerId:1,clientX:30,clientY:50},()=>opened++,timers);
hold.move({pointerId:1,clientX:33,clientY:52});task();assert.equal(opened,1,'stationary hold opens the emoji tray');

let taps=0,fire;
globalThis.__reel={React,useRef:value=>({current:value}),startReactionPress:(event,callback)=>{fire=callback;return {cancel(){},move(){}};}};
const source=fs.readFileSync('src/components/moments/ReelActions.jsx','utf8').replace(/^import[^;]+;/gm,'');
const js=ts.transpileModule('const {React,useRef,startReactionPress}=globalThis.__reel;const useEffect=()=>{},Heart="heart";'+source,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const {ReelHeart}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const {props}=ReelHeart({onHold:()=>opened++,onClick:()=>taps++});
props.onPointerDown({isPrimary:true,button:0});fire();props.onPointerUp();props.onClick({detail:1});
assert.equal(taps,0,'release after opening does not send a heart');
props.onPointerDown({isPrimary:true,button:0});props.onPointerUp();props.onClick({detail:1});
assert.equal(taps,1,'ordinary tap still toggles a heart');
props.onKeyDown({key:'F10',shiftKey:true,preventDefault(){}});assert.equal(opened,3,'keyboard can open the same tray');
props.onClick({detail:0});assert.equal(taps,2,'Enter and Space keep native activation');
console.log('PASS reel reaction holds, swipe cancellation, tap suppression and keyboard access');
