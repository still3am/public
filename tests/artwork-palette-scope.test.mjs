import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/hooks/useColorPalette.js',import.meta.url),'utf8').replace(/^import .*?;\n/,'').replace('export function ','function ');
const neutral=['#8b8b8b','#4b4b4b','#e8e8e8'];
function harness(){
 let sample,effect,cleanup,deps;const images=[];let draws=0;
 class FakeImage{constructor(){images.push(this);}set src(value){this.url=value;}}
 const document={createElement:()=>({getContext:()=>({drawImage:image=>{draws++;document.image=image;},getImageData:()=>({data:document.image.pixels||new Uint8Array([])})})})};
 const useState=initial=>{sample??=initial;return [sample,value=>{sample=value;}];};
 const useEffect=(fn,next)=>{if(JSON.stringify(deps)!==JSON.stringify(next)){deps=next;effect=fn;}};
 const use=new Function('useEffect','useState','Image','document',source+'\nreturn useColorPalette;')(useEffect,useState,FakeImage,document);
 return {render:(...args)=>use(...args),commit:()=>{if(effect){cleanup?.();cleanup=effect();effect=null;}},images,get draws(){return draws;},unmount:()=>cleanup?.()};
}
const red=new Uint8Array([180,30,40,255,180,30,40,255]),blue=new Uint8Array([20,40,190,255,20,40,190,255]);
test('new artwork never initially inherits previous artwork palette',()=>{const h=harness();assert.deepEqual(h.render('a',true,5),neutral);h.commit();h.images[0].pixels=red;h.images[0].onload();assert.notDeepEqual(h.render('a',true,5),neutral);assert.deepEqual(h.render('b',true,5),neutral);h.commit();h.images[1].pixels=blue;h.images[1].onload();assert.match(h.render('b',true,5)[0],/rgb\(22, 44, 210\)/);});
test('inactive surfaces never create an image, and old handlers are detached',()=>{const h=harness();h.render('a',true,5,false);h.commit();assert.equal(h.images.length,0);h.render('a',true,5,true);h.commit();const img=h.images[0],late=img.onload;h.render('a',true,5,false);h.commit();assert.equal(img.onload,null);assert.equal(img.onerror,null);late();assert.equal(h.draws,0);assert.deepEqual(h.render('a',true,5,false),neutral);});
test('late or failed image does not recolor current artwork',()=>{const h=harness();h.render('a');h.commit();const old=h.images[0].onload;h.render('b');h.commit();h.images[1].onerror();old();assert.deepEqual(h.render('b'),neutral);assert.equal(h.draws,0);});
test('transparent artwork pixels are ignored, fully transparent is neutral',()=>{const h=harness();h.render('a',true);h.commit();h.images[0].pixels=new Uint8Array([0,100,240,0,0,100,240,0,180,30,40,255]);h.images[0].onload();assert.match(h.render('a',true)[0],/rgb\(210, 35, 47\)/);h.render('b',true);h.commit();h.images[1].pixels=new Uint8Array([200,1,2,0,200,1,2,0]);h.images[1].onload();assert.deepEqual(h.render('b',true),neutral);});
test('settings changes trigger distinct palette sampling; unmount cleans up',()=>{const h=harness();h.render('a',false,3);h.commit();h.images[0].pixels=red;h.images[0].onload();assert.deepEqual(h.render('a',true,5),neutral);h.commit();h.unmount();assert.equal(h.images[1].onload,null);assert.equal(h.images[1].onerror,null);});
test('ArtworkFlow gates cover repair and palette extraction for inactive states',()=>{const flow=readFileSync(new URL('../src/components/ArtworkFlow.jsx',import.meta.url),'utf8');assert.match(flow,/appearance.enabled&&active!==false/);assert.equal((flow.match(/useCoverUrl\(enabled\?url:""\)/g)||[]).length,2);assert.equal((flow.match(/useColorPalette\(cover,true,5,enabled\)/g)||[]).length,2);});
