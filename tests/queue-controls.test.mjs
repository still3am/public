import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import React from 'react';
const source=fs.readFileSync('src/components/QueuePanel.jsx','utf8'),ast=ts.createSourceFile('QueuePanel.jsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JSX),env={React};
for(const n of ast.statements){if(!ts.isImportDeclaration(n))continue;const c=n.importClause;if(c?.name)env[c.name.text]=()=>null;for(const el of c?.namedBindings?.elements||[])env[el.name.text]=()=>null;}
let starts=0,autoplay;
Object.assign(env,{React,usePlayer:()=>({queue:[],currentIndex:-1,currentTrack:{id:'song'},repeat:'off',autoPlayNext:true,setAutoPlayNext:v=>autoplay=v}),usePlaySimilar:()=>({start:()=>starts++,loading:false}),useTransitions:()=>({mode:'off'}),TRANSITION_MODES:{OFF:'off'},useState:v=>[v,()=>{}],useRef:v=>({current:v}),useEffect:()=>{},useMemo:fn=>fn()});
const js=ts.transpileModule(source.replace(/^import[^;]+;/gm,''),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,module={exports:{}};
new Function('module','exports',...Object.keys(env),js)(module,module.exports,...Object.values(env));
const all=(n,test)=>!n||typeof n!=='object'?[]:[...(test(n)?[n]:[]),...React.Children.toArray(n.props?.children).flatMap(child=>all(child,test))];
const tree=module.exports.default({open:true,embedded:true}),group=all(tree,n=>n.props.className==='queue-playback-modes')[0],buttons=React.Children.toArray(group.props.children);
assert.equal(buttons.length,4);assert.match(buttons[2].props['aria-label'],/^Autoplay/);assert.equal(buttons[3].props['aria-label'],'Mix');
for(const button of buttons)assert(!React.Children.toArray(button.props.children).some(n=>typeof n==='string'),'controls are icon only');
buttons[3].props.onClick();await buttons[2].props.onClick();assert.equal(starts,1);assert.equal(autoplay,false);
assert.equal(all(tree,n=>n.props.className==='queue-discovery').length,0);
console.log('PASS queue uses four icon-only controls, places Mix beside Autoplay and preserves both actions');
