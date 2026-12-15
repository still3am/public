import fs from 'node:fs';
import ts from 'typescript';
import * as React from 'react';

// The isolated JSX suites strip imports. Supply the same brand components with
// static asset paths in place of Vite's URL imports.
const source=fs.readFileSync(new URL('../src/components/Logo.jsx',import.meta.url),'utf8').replace(/^import .*$/gm,'');
const js=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
globalThis.__brandReact=React;
const preamble="const React=globalThis.__brandReact,wordmark='/public-wordmark.svg',monogram='/public-monogram.svg';";
const brand=await import('data:text/javascript;base64,'+Buffer.from(preamble+js).toString('base64'));
globalThis.BrandCopy=brand.BrandCopy;
globalThis.BrandMark=brand.BrandMark;
