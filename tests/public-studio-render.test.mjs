import * as React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import fs from 'node:fs';
import ts from 'typescript';
import assert from 'node:assert/strict';
import * as engine from '../src/lib/publicStudio.js';
globalThis.studioFixture={React,engine};
globalThis.localStorage={getItem:key=>key.endsWith(':first')?JSON.stringify({start:Date.now(),takes:[{id:'1',prompt:'Private demo'}],spent:[]}):null};
for(const page of ['PublicStudio','Ownership']){
 const src=fs.readFileSync('src/pages/'+page+'.jsx','utf8').replace(/^import .*$/gm,'');
 const stub='const canUploadMusic=()=>false;const {React,engine}=globalThis.studioFixture,{useState,useEffect,useRef}=React,{creditsAt,suggest,sounds}=engine,useAuth=()=>({user:{id:globalThis.actor}}),usePlayer=()=>({});';
 const code=ts.transpileModule(stub+src,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
 const component=(await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default;
 const html=id=>{globalThis.actor=id;return renderToStaticMarkup(React.createElement(component));};
 assert.equal(html(null),'');
 if(page==='PublicStudio'){
  assert.match(html('first'),/Private demo/);
  assert.doesNotMatch(html('second'),/Private demo/);
  assert.match(html('second'),/Create free instrumental/);
 }else{
  assert.match(html('first'),/Checking access/);
  assert.doesNotMatch(html('first'),/Confirm ownership transfer/);
 }
}
