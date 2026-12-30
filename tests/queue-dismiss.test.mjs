import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import React from 'react';

const source = fs.readFileSync('src/components/QueuePanel.jsx', 'utf8');
const {outputText} = ts.transpileModule(source, {compilerOptions: {
  jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
}});
const hooks = {
  useState: v => [v, () => {}], useRef: v => ({current:v}), useMemo: fn => fn(), useEffect() {},
  useNavigate: () => () => {}, usePlayer: () => ({queue: [], currentIndex: -1, repeat: 'off'}),
  useTransitions: () => ({mode: 'off'}), TRANSITION_MODES: {OFF: 'off'},
  createPortal: node => node
};
const jsx = await import('react/jsx-runtime');
const component = {};
new Function('exports', 'require', 'document', outputText)(component,
  name => name.endsWith('/usePlaySimilar') ? {default:()=>({loading:false,start(){}})} : name === 'react/jsx-runtime' ? jsx : new Proxy(hooks, {get: (obj, key) => obj[key] ?? 'span'}), {body: {}});
function findClose(node) {
  if (!React.isValidElement(node)) return;
  if (node.type === 'button' && node.props['aria-label'] === 'Close queue') return node;
  return React.Children.toArray(node.props.children).map(findClose).find(Boolean);
}
let closed = 0;
const render = embedded => component.default({open: true, embedded, onClose: () => closed++});
const panel = render(false);
assert.equal(panel.props.role, 'dialog');
findClose(panel).props.onClick();
assert.equal(closed, 1);
panel.props.onKeyDown({key: 'Escape', stopPropagation() {}});
assert.equal(closed, 2);
assert.equal(findClose(render(true)), undefined);

function findDrag(node) {
  if (!React.isValidElement(node)) return;
  if (node.props.onDragEnd) return node.props.onDragEnd;
  return React.Children.toArray(node.props.children).map(findDrag).find(Boolean);
}
const repeat={id:'repeat'}, moves=[];
const player={queue:[repeat,{id:'playing'},repeat,{id:'other'},repeat],currentIndex:1,
  repeat:'off',moveInQueue:(from,to)=>moves.push([from,to])};
hooks.usePlayer=()=>player;
const drop=findDrag(render(false));
drop({source:{index:2},destination:{index:1}});
assert.deepEqual(moves,[[4,3]],'drag the selected occurrence, even if the same object appears in history');
player.currentIndex=2;
drop({source:{index:0},destination:{index:1}});
assert.equal(moves.length,1,'never move the song that just started playing');
player.queue=[...player.queue];player.queue[3]={id:'replacement'};
drop({source:{index:2},destination:{index:1}});
assert.equal(moves.length,1,'ignore a drop on a replaced row');

const actions=fs.readFileSync('src/components/track/useTrackActions.js','utf8');
const nextAction=actions.slice(actions.indexOf('label: "Play next"')).match(/onClick: (\(\) => \{[\s\S]*?\n      \}),/)[1];
const runNext=new Function('p','track','toast','return ('+nextAction+')()');
const added=[];
const p={...player,currentIndex:1,currentTrack:{id:'playing'},queue:[repeat,{id:'playing'},{id:'other'},repeat],addNextToQueue:t=>added.push(t.id)};
runNext(p,repeat,()=>{});
assert.deepEqual(moves.at(-1),[3,2]);
assert.deepEqual(added,[],'a past copy must not hide the upcoming copy');
p.queue.pop();
runNext(p,repeat,()=>{});
assert.deepEqual(added,['repeat'],'history alone does not prevent a replay');

// The receiver can refresh metadata mid-drag without changing the queue order.
player.device={kind:'tv',connected:true};
player.currentIndex=1;
player.queue=[repeat,{id:'playing'},repeat,{id:'other'},repeat];
const remoteDrop=findDrag(render(true));
player.queue=player.queue.map(t=>({...t}));
remoteDrop({source:{index:2},destination:{index:0}});
assert.deepEqual(moves.at(-1),[4,2]);
const count=moves.length;
player.device.connected=false;
remoteDrop({source:{index:1},destination:{index:0}});
assert.equal(moves.length,count);
console.log('PASS TV metadata refresh keeps repeat occurrence and disconnected drops are ignored');

const originalQueue=[{id:'previous'},{id:'playing'},{id:'first'},{id:'middle'},{id:'last'}];
player.device=undefined;player.currentIndex=1;player.queue=originalQueue;
const staleMiddle=findDrag(render(false));player.queue=[...originalQueue];player.queue[3]={id:'new-middle'};
const beforeMiddle=moves.length;staleMiddle({source:{index:0},destination:{index:2}});
assert.equal(moves.length,beforeMiddle,'a reordered/replaced intermediate row invalidates the drag, even when endpoints match');
assert.equal(component.sameQueueSnapshot([{i:2,trk:repeat}],[{i:2,trk:{...repeat}}],false),false);
assert.equal(component.sameQueueSnapshot([{i:2,trk:repeat}],[{i:2,trk:{...repeat}}],true),true);
assert.equal(component.sameQueueSnapshot([{i:2,trk:repeat}],[{i:3,trk:repeat}],true),false);
assert.match(source,/if\(!unmount\)setGestureRows\(null\)/,'cancel re-renders the latest queue rather than retaining a frozen visual');
assert.match(source,/if\(source.i<=current.currentIndex\|\|target.i<=current.currentIndex\)return false/);
console.log('PASS intermediate changes invalidate reordering and canceled gestures release the frozen row snapshot');
