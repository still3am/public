import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import * as React from "react";
import {renderToStaticMarkup} from "react-dom/server";

const read=path=>fs.readFileSync(path,"utf8");
globalThis.__publicUXReact=React;
const common=`
 const React=globalThis.__publicUXReact;
 const {useRef,useEffect}=React;
 const Icon=()=>null;
 const Link=({to,children,...props})=>React.createElement("a",{...props,href:to},children);
 const Button=({children,variant,...props})=>React.createElement("button",props,children);
 const BrandMark=()=>React.createElement("span",null,"PUBLIC");
 const AutoRecover=()=>null;
 const useAuth=()=>({user:{id:"listener"}});
`;
async function load(path,stubs){
 const source=read(path);
 const parsed=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JSX);
 assert.equal(parsed.parseDiagnostics.length,0,path+" must parse");
 const code=ts.transpileModule(common+"\n"+stubs+"\n"+source.replace(/^import[^;]+;/gm,""),{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
 return import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
}
const settings=await load("src/components/profile/SettingsSheet.jsx",`
 const useState=value=>React.useState(value==="Listening & appearance"?"Appearance":value);
 const usePlayer=()=>({}),usePlaybackAppearance=()=>({wanted:true});
 const useSafety=()=>({own:[]}),listAccounts=()=>[],onboardingComplete=()=>true;
 const GlassControl=()=>React.createElement("button",{"role":"switch","aria-label":"Liquid Glass"});
 const PaletteStudio=()=>React.createElement("p",null,"Flow source");
 const ThemeToggle=()=>null;
 const X=Icon,Orbit=Icon,AudioLines=Icon,Lightbulb=Icon,GitMerge=Icon,Trash2=Icon,ChevronRight=Icon,Sparkles=Icon,LogIn=Icon,LogOut=Icon,Sun=Icon,Moon=Icon,Shield=Icon,Headphones=Icon,FileText=Icon;
`);
const html=renderToStaticMarkup(React.createElement(settings.default,{onClose(){}}));
assert.match(html,/<button[^>]*aria-pressed="true"[^>]*>Theme<\/button>/);
assert.equal((html.match(/aria-pressed="false"/g)||[]).length,3);
assert.match(html,/Navigation appearance/);
assert.match(html,/aria-label="Liquid Glass"/);
assert.match(html,/Flow source/);
const support=await load("src/pages/Support.jsx",`
 const {useState}=React;
 const useSearchParams=()=>[new URLSearchParams(),()=>{}];
 const readMemberDraft=()=>globalThis.__uxDraft||{};
 const ChevronRight=Icon,LifeBuoy=Icon,FileUp=Icon,Plus=Icon,CheckCircle2=Icon;
`);
const form=()=>renderToStaticMarkup(React.createElement(support.default));
assert.doesNotMatch(form(),/type="email"/,"new support requests do not collect unused contact email");
assert.match(form(),/for="support-subject"/);
assert.match(form(),/aria-describedby="support-message-hint"/);
assert.match(form(),/0\/5000/);
assert.doesNotMatch(form(),/<main/,"support is inside the existing primary landmark");
globalThis.__uxDraft={email:"legacy@example.invalid",subject:"Support",message:"Old draft"};
const prior=form();
assert.match(prior,/Email from your previous draft/);
assert.match(prior,/legacy@example.invalid/);
assert.match(prior,/9\/5000/);
const sidebar=read("src/components/Sidebar.jsx");
assert.match(sidebar,/className="public-rail-menu-links"[\s\S]*?<div className="public-rail-menu-footer"/);
const rail=read("src/components/rail-dock.css");
assert.match(rail,/\.public-rail-menu-links\{[^}]*overflow-y:auto/);
assert.match(rail,/\.public-rail-menu-footer\{flex:none/);
const mobile=read("src/components/MobileMoreSheet.jsx");
assert.match(mobile,/shrink-0 mb-3[\s\S]*?Customize navigation[\s\S]*?overflow-y-auto/);
const experience=read("src/experience.css");
assert.match(experience,/\.pm-settings-jumps\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
assert.match(read("src/components/profile/settings-panel.css"),/button\[aria-pressed=true\]:is\(:hover,:focus-visible\)\{color:hsl\(var\(--foreground\)\)/);
for(const path of ["src/components/Sidebar.jsx","src/components/MobileMoreSheet.jsx"]){
 const parsed=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,ts.ScriptKind.JSX);
 assert.equal(parsed.parseDiagnostics.length,0,path+" must parse");
}
console.log("PASS Settings selected category, Liquid Glass entry, persistent More actions, support form, legacy draft retention and JSX parsing");
