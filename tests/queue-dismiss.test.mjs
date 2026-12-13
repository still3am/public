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
