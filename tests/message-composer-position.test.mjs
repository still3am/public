import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import postcss from 'postcss';

const css = postcss.parse(fs.readFileSync('src/components/messages/messages-layout.css', 'utf8'));
const source = fs.readFileSync('src/pages/Messages.jsx', 'utf8');
function declarations(selector) {
  const result = {};
  css.walkRules(rule => {
    if (rule.parent.type !== 'root' || !rule.selectors.includes(selector)) return;
    rule.walkDecls(declaration => { result[declaration.prop] = declaration.value; });
  });
  return result;
}
const frame = declarations('.public-messages');
assert.equal(frame.position, 'fixed');
assert.equal(frame.inset, '0', 'the normal route fills every edge of the viewport');
assert.equal(frame.height, 'auto', 'a reported visual height cannot shorten the normal page');
assert.equal(frame['max-height'], 'none');
assert.equal(frame.padding, '0', 'the route does not reserve an unpainted safe-area strip');
const keyboard = declarations('.public-messages[data-keyboard="true"]');
assert.equal(keyboard.height, 'var(--messages-viewport-height,100dvh)');
assert.equal(keyboard.bottom, 'auto', 'only the keyboard uses a measured height');
const composer = declarations('.public-messages .public-messages-thread > .public-messages-compose');
assert.equal(composer['flex'], '0 0 auto');
assert.equal(composer.margin, '0');
assert.ok(composer.padding.endsWith('max(8px,env(safe-area-inset-bottom,0px))'));
assert.equal(composer.background, 'transparent');
assert.equal(declarations('.public-messages[data-keyboard="true"] .public-messages-compose')['padding-bottom'], '8px');
assert.equal(declarations('.public-messages-layout > .public-messages-thread')['padding'], '0');

const start = source.indexOf('function readMessageViewport()');
const end = source.indexOf('\nfunction MessagesPage', start);
assert.ok(start >= 0 && end > start);
const read = source.slice(start, end) + '\nreadMessageViewport()';
for (const scenario of [
  { innerHeight:852, visualViewport:{height:798,offsetTop:0,scale:1}, expected:{height:852,top:0,keyboardOpen:false} },
  { innerHeight:852, visualViewport:{height:492,offsetTop:24,scale:1}, expected:{height:492,top:24,keyboardOpen:true} },
  { innerHeight:852, visualViewport:{height:798,offsetTop:54,scale:1}, expected:{height:852,top:0,keyboardOpen:false} },
  { innerHeight:900, visualViewport:{height:900,offsetTop:0,scale:1}, expected:{height:900,top:0,keyboardOpen:false} },
  { innerHeight:852, visualViewport:{height:426,offsetTop:30,scale:2}, expected:{height:852,top:0,keyboardOpen:false} },
  { innerHeight:700, expected:{height:700,top:0,keyboardOpen:false} },
]) {
  const actual = JSON.parse(JSON.stringify(vm.runInNewContext(read, {window:scenario})));
  assert.deepEqual(actual, scenario.expected);
}
assert.match(source, /data-keyboard=\{viewport.keyboardOpen\}/);
console.log('PASS Messages fills the screen, keeps safe-area padding inside the composer, and follows keyboard open/close without a bottom gap');
