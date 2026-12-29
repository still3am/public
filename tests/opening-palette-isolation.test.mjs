import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import * as React from "react";
import {renderToStaticMarkup} from "react-dom/server";
const read=path=>readFileSync(path,"utf8");
const map=new Map([
 ["public-theme","dark"],
 ["public-theme-dark-palette","Electric Lime"], // a legacy setting with unknown ownership
 ["public-theme-dark-palette:known","Petrol Blue"],
 ["public-theme-dark-palette:other","Copper Ember"],
]);
const vars=new Map([["--tone-background","100 50% 50%"]]);
const root={dataset:{publicPalette:"Electric Lime",pmCustom:"true",profilePaletteMode:"light"},classList:{toggle(){}},style:{setProperty:(k,v)=>vars.set(k,v),removeProperty:k=>vars.delete(k)},removeAttribute(name){delete this.dataset[name==="data-public-palette"?"publicPalette":"profilePaletteMode"]}};
globalThis.document={documentElement:root};
globalThis.localStorage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
globalThis.window={localStorage:globalThis.localStorage,matchMedia:()=>({matches:true}),dispatchEvent(){}};
globalThis.CustomEvent=class {};
const source=read("src/lib/useTheme.js")
 .replace(/^import \{useCallback[^;]+;$/m,"")
 .replace('"./themePalettes.js"',JSON.stringify(new URL("../src/lib/themePalettes.js",import.meta.url).href));
const {setThemePaletteAccount,activateViewedProfilePalette,getPersonalThemePalette}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
assert.equal(root.dataset.publicPalette,undefined,"before authentication, a legacy palette must not render");
assert.equal(root.dataset.profilePaletteMode,undefined);
assert.equal(root.dataset.pmCustom,undefined);
assert.equal(vars.has("--tone-background"),false);
assert.equal(getPersonalThemePalette(),"Original");
setThemePaletteAccount("fresh",{resolved:false});
assert.equal(root.dataset.publicPalette,undefined);
setThemePaletteAccount("fresh",{resolved:true});
assert.equal(getPersonalThemePalette(),"Original");
assert.equal(root.dataset.publicPalette,undefined);
assert.equal(map.has("public-theme-dark-palette:fresh"),false,"no guest to member migration");
setThemePaletteAccount("known");
assert.equal(root.dataset.publicPalette,"Petrol Blue","retain an actual account selection");
const close=activateViewedProfilePalette("known","Soft Sage");
assert.equal(root.dataset.publicPalette,"Soft Sage");
setThemePaletteAccount("known",{resolved:false});
assert.equal(root.dataset.publicPalette,undefined,"no previous profile color during reauthentication");
setThemePaletteAccount("other");
assert.equal(root.dataset.publicPalette,"Copper Ember");
close();
assert.equal(root.dataset.publicPalette,"Copper Ember","stale profile cleanup does not override next account");
setThemePaletteAccount("fresh");
assert.equal(root.dataset.publicPalette,undefined);
setThemePaletteAccount(null,{resolved:true});
assert.equal(root.dataset.publicPalette,"Electric Lime","only an authenticated-as-guest context may use a guest choice");
setThemePaletteAccount(null,{resolved:false});
assert.equal(root.dataset.publicPalette,undefined);

const css=read("src/components/public-opening.css");
assert.match(css,/background:#f8f8f9;color:#17171a/);
assert.match(css,/html\.dark \.public-opening\{background:#101012;color:#f8f8f9/);
assert.doesNotMatch(css,/var\(--(?:background|foreground|palette|tone)|infinite/);
assert.match(css,/prefers-reduced-motion:no-preference/);
assert.match(read("index.html"),/html\.dark:has\(#root:empty\)/);
const auth=read("src/lib/AuthContext.jsx");
assert.match(auth,/resolved:authChecked && !isLoadingAuth && !isLoadingPublicSettings && !authError/);
globalThis.__openingReact=React;
const jsx=read("src/components/PublicOpening.jsx").replace(/^import[^;]+;/gm,"");
const opening=await import("data:text/javascript;base64,"+Buffer.from(ts.transpileModule('const React=globalThis.__openingReact;const Logo=()=>React.createElement("span",null,"PUBLIC");\n'+jsx,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText).toString("base64"));
const html=renderToStaticMarkup(React.createElement(opening.default));
assert.match(html,/role="status"/);
assert.match(html,/Opening PUBLIC/);
assert.doesNotMatch(html,/progressbar|public-opening-line|spinner/);
for(const path of ["src/lib/AuthContext.jsx","src/components/PublicOpening.jsx"]){
 const parsed=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,ts.ScriptKind.JSX);
 assert.equal(parsed.parseDiagnostics.length,0,path);
}
console.log("PASS neutral first load, no cross-account palette migration, verified palette restoration, visitor cleanup, and minimal accessible opening screen");
