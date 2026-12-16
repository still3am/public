import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import {DEFAULT_PURE,normalizePure,pureParameters,createPureGraph,readPure} from "../src/lib/pureAudio.js";
assert.deepEqual(normalizePure(null), DEFAULT_PURE);
assert.deepEqual(normalizePure({ enabled: "yes", clarity: 80 }), DEFAULT_PURE);
assert.deepEqual(normalizePure({ enabled: true, clarity: 80, bass: 50, balance: 30 }), { enabled: true });

globalThis.localStorage = { getItem: () => JSON.stringify({ enabled: true, clarity: 20, bass: 70 }) };
assert.deepEqual(readPure(), { enabled: true }, "keep the listener's previous on/off choice");
globalThis.localStorage = { getItem() { throw Error("storage blocked"); } };
assert.deepEqual(readPure(), DEFAULT_PURE);

const quiet = { level: 0.06, peak: 0.3 };
const dense = { level: 0.45, peak: 0.98 };
const enabled = { enabled: true };
const quietSettings = pureParameters(enabled, quiet);
const denseSettings = pureParameters(enabled, dense);
assert.ok(quietSettings.bass > denseSettings.bass);
assert.ok(quietSettings.presence > denseSettings.presence);
assert.ok(denseSettings.ratio > quietSettings.ratio);
assert.ok(denseSettings.threshold < quietSettings.threshold);
assert.ok(denseSettings.ratio <= 1.9);
assert.deepEqual(pureParameters(enabled, { level: NaN, peak: Infinity }), pureParameters(enabled));
assert.deepEqual(pureParameters(enabled, quiet, {
  bass_boost_db: 0, presence_boost_db: 0, peak_control: 0
}), pureParameters(DEFAULT_PURE));
const unsafe = pureParameters(enabled, quiet, { bass_boost_db: 400, presence_boost_db: -70, peak_control: 80 });
assert.equal(unsafe.bass, 1.5);
assert.equal(unsafe.presence, 0);
for (const signal of [quiet, dense]) {
  const p = pureParameters(enabled, signal);
  assert.ok(p.headroom * 10 ** ((p.bass + p.presence + p.air) / 20) <= 1.00000001);
}

const bypass = pureParameters(DEFAULT_PURE, dense);
assert.equal(bypass.headroom, 1);
assert.equal(bypass.ratio, 1);
for (const key of ["bass", "presence", "air", "mud", "threshold", "knee"]) assert.equal(bypass[key], 0);

let nodes = [], scheduled = 0, reads = 0, samples = 0;
const param = () => ({
  value: 0,
  cancelScheduledValues() {},
  setTargetAtTime(value, time, smoothing) { this.value = value; assert.equal(smoothing, 0.12); scheduled++; },
});
const node = type => {
  const item = {
    type, connections: [], gain: param(), frequency: param(), Q: param(),
    threshold: param(), ratio: param(), knee: param(), attack: param(), release: param(),
    connect(next) { this.connections.push(next); },
  };
  nodes.push(item);
  return item;
};
const ctx = {
  currentTime: 0, state: "running",
  createBiquadFilter: () => node("filter"),
  createGain: () => node("gain"),
  createDynamicsCompressor: () => node("compressor"),
  createAnalyser() {
    return Object.assign(node("meter"), {
      getFloatTimeDomainData(buffer) { reads++; buffer.fill(samples); },
    });
  },
};
const graph = createPureGraph(ctx);
assert.equal(nodes.length, 7);
for (let i = 0; i < 5; i++) assert.deepEqual(nodes[i].connections, [nodes[i + 1]]);
assert.equal(graph.input, nodes[6]);
assert.deepEqual(graph.input.connections, [nodes[0]]);
assert.equal(graph.output, nodes[5]);

graph.measure();
assert.equal(reads, 0, "the meter stays idle while PURE is bypassed");
graph.apply(enabled);
const initialBass = nodes[0].gain.value;
const initialRatio = nodes[5].ratio.value;
assert.ok(scheduled >= 10);
graph.measure();
assert.equal(nodes[0].gain.value, initialBass, "silence does not change tuning");
samples = 0.95;
graph.measure();
assert.ok(nodes[0].gain.value < initialBass);
assert.ok(nodes[5].ratio.value > initialRatio);
assert.ok(nodes[5].ratio.value < denseSettings.ratio, "changes are smoothed");
graph.setTuning({ bass_boost_db: 0, presence_boost_db: 0, peak_control: 0 });
assert.equal(nodes[0].gain.value, 0);
assert.equal(nodes[2].gain.value, 0);
assert.equal(nodes[4].gain.value, 1);
assert.equal(nodes[5].ratio.value, 1);
graph.setTuning();
graph.apply(DEFAULT_PURE);
assert.equal(nodes[0].gain.value, 0);
assert.equal(nodes[4].gain.value, 1);
assert.equal(nodes[5].ratio.value, 1);

const offlineGraph = createPureGraph({ ...ctx, createAnalyser: undefined });
offlineGraph.apply(enabled);
assert.doesNotThrow(() => offlineGraph.measure());
console.log("PASS adaptive PURE, legacy preference, backend tuning limits, and neutral bypass");

const source=fs.readFileSync("src/context/PlayerContext.jsx","utf8"),ast=ts.createSourceFile("player.jsx",source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JSX);
let expression;const walk=n=>{if(ts.isVariableDeclaration(n)&&n.name.getText(ast)==="setPureEnabled")expression=n.initializer.arguments[0].getText(ast);ts.forEachChild(n,walk);};walk(ast);assert.ok(expression);
function fixture(){
 const state={},env={nativeAudio:{current:false},isPlayingRef:{current:true},pureRef:{current:{...DEFAULT_PURE}},pureRequestRef:{current:0},pureRemoteRef:{current:false},pureGraphRef:{current:graph},audioCtxRef:{current:ctx},ensureGraph:()=>ctx,setPureError:v=>state.error=v,setPureState:v=>state.value=v};
 const change=new Function(...Object.keys(env),"return ("+expression+")")(...Object.values(env));return {state,env,change};
}
{
 const {state,change}=fixture();assert.equal(await change(true),true);assert.equal(state.value.enabled,true);await change(false);assert.equal(state.value.enabled,false);
}
{
 const {state,env,change}=fixture();env.pureRemoteRef.current=true;assert.equal(await change(true),false);assert.match(state.error,/this device/);assert.equal(env.pureRef.current.enabled,false);
}
{
 const {state,env,change}=fixture();env.ensureGraph=()=>null; // Recompile to use replacement dependency.
 const failed=new Function(...Object.keys(env),"return ("+expression+")")(...Object.values(env));assert.equal(await failed(true),false);assert.match(state.error,/could not start/);
}
{
 const {state,env}=fixture();let reject;const suspended={...ctx,state:"suspended",resume:()=>new Promise((_,r)=>{reject=r;})};env.ensureGraph=()=>suspended;
 const change=new Function(...Object.keys(env),"return ("+expression+")")(...Object.values(env));
 const pending=change(true);await change(false);reject(Error("blocked"));await pending;assert.equal(state.value.enabled,false);assert.equal(state.error,"");
}
{
 const {state,env}=fixture();env.isPlayingRef.current=false;env.audioCtxRef.current=null;env.pureGraphRef.current=null;let starts=0;
 env.ensureGraph=()=>{starts++;return null;};
 const change=new Function(...Object.keys(env),"return ("+expression+")")(...Object.values(env));
 assert.equal(await change(true),true,"PURE can be selected before any music is playing");
 assert.equal(state.value.enabled,true);assert.equal(starts,0,"saving idle preferences must not require an audio engine");
 await change(false);assert.equal(state.value.enabled,false);
 console.log("PASS idle/paused users can enable and disable PURE without starting Web Audio");
}
{
 let ensureExpression;const find=n=>{if(ts.isVariableDeclaration(n)&&n.name.getText(ast)==="ensureGraph")ensureExpression=n.initializer.arguments[0].getText(ast);ts.forEachChild(n,find);};find(ast);
 const state={},pureRef={current:{...DEFAULT_PURE,enabled:true}};
 const ensure=new Function("nativeAudio","configurePlaybackSession","audioCtxRef","pureRef","setPureState","setPureError","window","return ("+ensureExpression+")")({current:false},()=>{},{current:null},pureRef,v=>{state.value=v;},v=>{state.error=v;},{});
 assert.equal(ensure(),null);assert.equal(state.value.enabled,false);assert.match(state.error,/could not start/);
 console.log("PASS a deferred activation failure disables PURE instead of showing a false active badge");
}
console.log("PASS player activation, remote-playback restrictions, unavailable engines and stale resume failures preserve user intent");
const settings = fs.readFileSync("src/components/profile/SettingsSheet.jsx", "utf8");
assert.equal((settings.match(/<SettingSwitch label="PURE"/g) || []).length, 1);
assert.doesNotMatch(settings, /PureControls|Fine-tune|Hold to compare|Your presets/);
assert.match(source, /readAppSetting\(\)/);
assert.match(source, /setting\?\.pure_audio_tuning/);
const schema = JSON.parse(fs.readFileSync("base44/entities/AppSetting.jsonc", "utf8"));
assert.equal(schema.properties.pure_audio_tuning.properties.peak_control.maximum, 1);
assert.deepEqual(schema.rls.update, { user_condition: { role: "admin" } });
console.log("PASS PURE has one user switch, with tuning owned by the app's backend settings");

{
 const {env,state,change}=fixture();
 env.nativeAudio.current=true;
 let called=0;
 env.ensureGraph=()=>{called++;return ctx};
 assert.equal(await change(true),false);
 assert.equal(called,0);
 assert.match(state.error,/reliable playback/);
 assert.equal(env.pureRef.current.enabled,false);
}
