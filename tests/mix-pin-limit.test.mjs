import assert from 'node:assert/strict';
import fs from 'node:fs';
const code=fs.readFileSync('src/lib/aiPlaylist.js','utf8').replace(/^import .*base44Client.*$/m,
 'const base44={integrations:{Core:{InvokeLLM:async()=>({track_ids:globalThis.mixResponse})}}};');
const {generateMix}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const rows=['a','b','c','d','e','f','g'].map(id=>({id,title:id,artist:'Artist '+id,is_published:true}));
async function build(response,pinned,size=5){
 globalThis.mixResponse=response;
 return (await generateMix({rows,prompt:'Pop',user:{},pinned,size})).trackIds;
}
assert.deepEqual(await build(['a','b','c','d','e'],['f']),['a','b','c','d','f']);
assert.deepEqual(await build(['a','b','c','d','e','f'],['b','f']),['a','b','c','d','f']);
assert.deepEqual(await build(['a','b','c'],['f','f','g'],1),['f','g']);
assert.deepEqual(await build(['a','b','c'],['missing','c'],2),['a','c']);
