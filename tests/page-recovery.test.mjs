import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import {withReadTimeout} from "../src/lib/readTimeout.js";
assert.equal(await withReadTimeout(Promise.resolve("ready"),20),"ready");
const original=Object.assign(new Error("Forbidden"),{status:403});
await assert.rejects(withReadTimeout(Promise.reject(original),20),error=>error===original);
let late;
const pending=new Promise(resolve=>late=resolve);
await assert.rejects(withReadTimeout(pending,5),error=>error.status===408&&error.code==="READ_TIMEOUT");
late("late response");await Promise.resolve();
let timers=0,cleared=0;
const originalSet=globalThis.setTimeout,originalClear=globalThis.clearTimeout;
globalThis.setTimeout=(...args)=>{timers++;return originalSet(...args);};
globalThis.clearTimeout=timer=>{cleared++;originalClear(timer);};
await withReadTimeout(Promise.resolve(null),20);
await assert.rejects(withReadTimeout(Promise.reject(new Error("failed")),20));
globalThis.setTimeout=originalSet;globalThis.clearTimeout=originalClear;
assert.equal(timers,cleared,"completed reads do not leave deadline timers behind");

class Component {constructor(props){this.props=props;}setState(patch){this.state={...this.state,...patch};}}
const React={createElement:(type,props,...children)=>({type,props:{...props,children:children.flat(Infinity)}})};
globalThis.__pageRecovery={Component,React};
const compiled=ts.transpileModule(fs.readFileSync("src/components/ErrorBoundary.jsx","utf8").replace(/^import[^;]+;/gm,""),{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const {default:Boundary}=await import("data:text/javascript;base64,"+Buffer.from("const {Component,React}=globalThis.__pageRecovery;const AutoRecover=()=>null;\n"+compiled).toString("base64"));
const all=n=>n&&typeof n==="object"?[n,...(n.props?.children||[]).flatMap(all)]:[];
const boundary=new Boundary({scope:"page",resetKey:"home",children:"page"});
assert.equal(boundary.render(),"page");
boundary.state=Boundary.getDerivedStateFromError();
let fallback=boundary.render();assert.equal(fallback.props.role,"alert");
const retry=all(fallback).find(n=>typeof n.props?.run==="function");
assert.ok(retry,"a failed page offers automatic recovery");
retry.props.run();assert.equal(boundary.render(),"page","retry remounts only the failed page");
boundary.state=Boundary.getDerivedStateFromError();
boundary.props={...boundary.props,resetKey:"search"};
boundary.componentDidUpdate({resetKey:"home"});
assert.equal(boundary.render(),"page","navigation clears a failed route");
boundary.state=Boundary.getDerivedStateFromError();
boundary.componentDidUpdate({resetKey:"search"});
assert.equal(boundary.state.error,true,"same broken route does not get stuck in a retry loop");
const layout=fs.readFileSync("src/components/Layout.jsx","utf8");
assert.equal((layout.match(/<ErrorBoundary scope="page"/g)||[]).length,2,"retained tabs and outlet routes both isolate page failures");
const auth=fs.readFileSync("src/lib/AuthContext.jsx","utf8");
assert.ok(auth.includes("withReadTimeout(base44.auth.me())"));
assert.ok(auth.includes("if(request!==appVersion.current)return;"));
console.log("PASS read deadlines, timer cleanup, page-only retry, navigation recovery and retained-tab isolation");

const {readAllPages}=await import('../src/lib/readPages.js');
const {readLibraryRows}=await import('../src/lib/libraryRows.js');
const realTimeout=globalThis.setTimeout;
globalThis.setTimeout=(fn,ms)=>realTimeout(fn,Math.min(ms,5));
try{
 await assert.rejects(readAllPages(()=>new Promise(()=>{})),error=>error.code==='READ_TIMEOUT','catalog list cannot remain pending forever');
 await assert.rejects(readLibraryRows({filter:()=>new Promise(()=>{})},{user_id:'owner'}),error=>error.code==='READ_TIMEOUT','saved library reads have a recoverable deadline');
}finally{globalThis.setTimeout=realTimeout;}