import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
const source = fs.readFileSync('src/components/PlaybackSeekSlider.jsx', 'utf8');
const body = source.slice(source.indexOf('export function seekKeyValue'), source.indexOf('  return <div className="public-playback-seek"'))
  .replace('export function seekKeyValue', 'function seekKeyValue').replace('export default function PlaybackSeekSlider', 'function PlaybackSeekSlider')
  + '  return { begin, change, finish, cancel, key, value, gesture };\n}';
function harness() {
  let refs = [], state = [], idx = 0, sid = 0, actions = [];
  const useRef = value => refs[idx++] ?? (refs[idx - 1] = { current: value });
  const useState = value => { const i=sid++; if (!(i in state)) state[i]=value; return [state[i], next=>{state[i]=next;}]; };
  const useEffect = fn => fn();
  const { PlaybackSeekSlider, seekKeyValue } = new Function('useRef','useState','useEffect',body+'\nreturn { PlaybackSeekSlider, seekKeyValue };')(useRef,useState,useEffect);
  const render = (duration=120,position=30,onSeek=v=>actions.push(v)) => { idx=0;sid=0;return PlaybackSeekSlider({duration,position,onSeek}); };
  return { render, actions, state, seekKeyValue };
}
const ev=(more={})=>({ pointerId:1,button:0,isPrimary:true,pointerType:'mouse',stopPropagation(){},preventDefault(){},currentTarget:{setPointerCapture(){}},...more });
test('finger/mouse movement updates preview only; one matching release commits',()=>{
  let h=harness(), s=h.render();s.begin(ev());s.change({target:{value:91}});s.change({target:{value:95}});
  assert.deepEqual(h.actions,[]);assert.equal(h.render().value,95);
  s.finish(ev({pointerId:2}));assert.deepEqual(h.actions,[]);
  s.finish(ev());s.finish(ev());s.cancel(ev());assert.deepEqual(h.actions,[95]);assert.equal(h.render().value,30);
});
test('pointer cancellation and loss never commit, and unrelated pointer cannot cancel',()=>{
  let h=harness(),s=h.render();s.begin(ev());s.change({target:{value:80}});s.cancel(ev({pointerId:2}));assert.equal(h.render().value,80);
  s.cancel(ev());s.finish(ev());assert.deepEqual(h.actions,[]);assert.equal(h.render().value,30);
});
test('lost duration clears active drag, release on disabled slider is ignored',()=>{
  let h=harness(),s=h.render();s.begin(ev());s.change({target:{value:70}});s=h.render(0);s.finish(ev());s.change({target:{value:70}});
  assert.equal(h.render(0).value,0);assert.deepEqual(h.actions,[]);assert.equal(h.render().value,30);
});
test('pointer capture failure does not prevent ordinary release, and nonprimary rejected',()=>{
  let h=harness(), s=h.render();s.begin(ev({isPrimary:false}));assert.equal(s.gesture.current,null);
  s.begin(ev({currentTarget:{setPointerCapture(){throw Error('capture');}}}));s.change({target:{value:125}});s.finish(ev());
  assert.deepEqual(h.actions,[120]);assert.equal(h.render().value,30);
});
test('keyboard seeks bounded steps, fine arrows, home/end and page keys',()=>{
  const h=harness(),s=h.render(),f=h.seekKeyValue;
  assert.equal(f('Home',30,120),0);assert.equal(f('End',30,120),120);assert.equal(f('ArrowRight',30,120),35);
  assert.equal(f('ArrowLeft',2,120),0);assert.equal(f('ArrowDown',30,120,true),29);assert.equal(f('PageUp',30,120),42);
  assert.equal(f('PageDown',4,120),0);assert.equal(f('ArrowUp',30,0),null);assert.equal(f('Enter',30,120),null);
  s.key(ev({key:'End'}));s.key(ev({key:'ArrowLeft',ctrlKey:true}));assert.deepEqual(h.actions,[120]);
});
test('preview clears before a seek callback throws and next gesture can recover',()=>{
  const h=harness(),s=h.render(120,30,()=>{throw Error('failed seek');});s.begin(ev());s.change({target:{value:80}});
  assert.throws(()=>s.finish(ev()),/failed seek/);assert.equal(h.render().value,30);assert.equal(s.gesture.current,null);
});
test('native range retains touch and keyboard accessibility without pointer focus outline',()=>{
  const css=fs.readFileSync('src/components/playback-seek-slider.css','utf8');
  assert.match(source,/type="range" aria-label="Seek playback"/);assert.match(source,/onPointerCancel=\{cancel\}/);
  assert.match(css,/:has\(input:focus-visible\)/);assert.doesNotMatch(css,/:focus-within/);assert.match(css,/@media\(pointer:coarse\).*44px/);
});
