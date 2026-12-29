import test from "node:test";
import assert from "node:assert/strict";
import {createHaloActivity} from "../src/lib/haloActivity.js";
function fixture(){
 let t=0,id=0,allowed=true;const timers=new Map();
 function advance(ms){t+=ms;for(const [key,job] of [...timers])if(job.at<=t){timers.delete(key);job.fn();}}
 function surface(){return {isConnected:true,attrs:new Set(),setAttribute(key){this.attrs.add(key)},removeAttribute(key){this.attrs.delete(key)}}}
 const gate=createHaloActivity({now:()=>t,schedule:(fn,ms)=>{timers.set(++id,{fn,at:t+ms});return id},cancel:i=>timers.delete(i),allowed:()=>allowed,duration:7600});
 return {advance,surface,gate,timers,disable:()=>{allowed=false;}};
}
test("one lap wakes on interaction, repeated motion coalesces timer and pauses without reset",()=>{
 const f=fixture(),a=f.surface();assert.ok(f.gate.pulse(a));assert.ok(a.attrs.has("data-pm-halo-active"));assert.equal(f.timers.size,1);
 for(let i=0;i<30;i++){f.advance(10);f.gate.pulse(a);}
 assert.equal(f.timers.size,1);f.advance(7300);assert.ok(a.attrs.size);assert.equal(f.timers.size,1);
 f.advance(300);assert.equal(a.attrs.size,0);assert.equal(f.timers.size,0);
 assert.ok(f.gate.pulse(a));assert.equal(a.attrs.size,1);f.gate.clear();assert.equal(a.attrs.size,0);
});
test("multiple surfaces independently expire and detached/reduced state cannot run",()=>{
 const f=fixture(),a=f.surface(),b=f.surface();f.gate.pulse(a);f.advance(1000);f.gate.pulse(b);a.isConnected=false;
 f.gate.prune(s=>s.isConnected);assert.equal(a.attrs.size,0);assert.equal(b.attrs.size,1);f.advance(6600);assert.equal(b.attrs.size,1);
 f.disable();f.advance(1000);assert.equal(b.attrs.size,0);assert.equal(f.timers.size,0);assert.equal(f.gate.pulse(b),false);
});
test("CSS keeps existing perimeter geometry, pauses idle and always pauses hidden",async()=>{
 const fs=await import("node:fs/promises");const css=await fs.readFile(new URL("../src/components/navigation-orbit.css",import.meta.url),"utf8"),source=await fs.readFile(new URL("../src/components/NavigationGlass.jsx",import.meta.url),"utf8");
 assert.match(css,/pm-edge-lap 7\.6s linear infinite/);
 assert.ok(css.includes("[data-pm-halo-active]::before")&&css.includes("animation-play-state:paused !important")&&css.includes("animation-play-state:running"));
 assert.ok(source.includes("halo.clear()")&&source.includes("focusin")&&source.includes("dockSettled"));
});
