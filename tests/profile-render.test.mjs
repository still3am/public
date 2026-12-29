import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import React from 'react';
const source=fs.readFileSync('src/pages/Profile.jsx','utf8');
const ast=ts.createSourceFile('Profile.jsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JSX);
const env={React};
for(const node of ast.statements){if(!ts.isImportDeclaration(node))continue;const clause=node.importClause;if(clause?.name)env[clause.name.text]=()=>null;for(const el of clause?.namedBindings?.elements||[])env[el.name.text]=()=>null;}
const profile={id:'me',display_name:'Listener',role:'admin',profile_background_mode:'custom',profile_background_colors:['#225588','#994488'],top_track_ids:[]};
let flow=true;
Object.assign(env,{React,useState:value=>[typeof value==='function'?value():value,()=>{}],useRef:current=>({current}),useEffect:()=>{},useMemo:fn=>fn(),useCallback:fn=>fn,useLocation:()=>({pathname:'/profile'}),usePlaybackAppearance:()=>({enabled:flow}),getCachedUser:()=>profile,cachedProfileSummary:()=>({relationship:false,followers:0,following:0,likes:0,plays:0}),useCoverPalette:()=>({colors:[],loading:false}),useCoverUrl:x=>x,profileGradient:()=>'',useAuth:()=>({user:profile}),useSafety:()=>({blocked:new Set()}),usePendingFollows:()=>({isPending:()=>false,cancel:()=>false})});
const code=ts.transpileModule(source.replace(/^import[^;]+;/gm,'')+'\nexport {ProfilePage};',{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const module={exports:{}};new Function('module','exports',...Object.keys(env),code)(module,module.exports,...Object.values(env));
const render=isOwn=>module.exports.ProfilePage({me:profile,isOwn,targetId:isOwn?'me':'other',id:isOwn?undefined:'other',checkUserAuth:()=>{}});
for(const own of [true,false])for(const enabled of [true,false]){flow=enabled;assert.ok(render(own));}
console.log('PASS own and visitor profile JSX renders with Flow enabled and disabled');
