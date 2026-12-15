import './brand-fixture.mjs';
import * as React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import fs from 'node:fs';
import ts from 'typescript';
import assert from 'node:assert/strict';

globalThis.ownershipReact=React;
const src=fs.readFileSync('src/pages/Ownership.jsx','utf8').replace(/^import .*$/gm,'');
const stub='const React=globalThis.ownershipReact,{useState,useEffect}=React,useAuth=()=>({user:{id:globalThis.actor}});';
const code=ts.transpileModule(stub+src,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const component=(await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default;
const html=id=>{globalThis.actor=id;return renderToStaticMarkup(React.createElement(component));};
assert.equal(html(null),'');
assert.match(html('first'),/Checking access/);
assert.doesNotMatch(html('first'),/Confirm ownership transfer/);
