import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import React from 'react';

const source = fs.readFileSync('src/components/QueuePanel.jsx', 'utf8');
const {outputText} = ts.transpileModule(source, {compilerOptions: {
  jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
}});
const hooks = {
  useState: v => [v, () => {}], useMemo: fn => fn(), useEffect() {},
  useNavigate: () => () => {}, usePlayer: () => ({queue: [], currentIndex: -1, repeat: 'off'}),
  useTransitions: () => ({mode: 'off'}), TRANSITION_MODES: {OFF: 'off'},
  createPortal: node => node
};
const jsx = await import('react/jsx-runtime');
const component = {};
new Function('exports', 'require', 'document', outputText)(component,
  name => name === 'react/jsx-runtime' ? jsx : new Proxy(hooks, {get: (obj, key) => obj[key] ?? 'span'}), {body: {}});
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
