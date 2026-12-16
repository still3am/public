import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const source=fs.readFileSync('src/components/FullScreenPlayer.jsx','utf8'),ast=ts.createSourceFile('player.jsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JSX);
let action,visible;
function visit(node){
 if(ts.isVariableDeclaration(node)&&node.name.getText(ast)==='toggleQueue')action=node.initializer.getText(ast);
 if(ts.isVariableDeclaration(node)&&node.name.getText(ast)==='showingLyrics')visible=node.initializer.getText(ast);
 if(ts.isJsxOpeningElement(node)&&node.attributes.properties.some(p=>ts.isJsxAttribute(p)&&p.name.getText(ast)==='className'&&p.initializer?.text?.includes('full-player-queue-toggle'))){action=node.attributes.properties.find(p=>ts.isJsxAttribute(p)&&p.name.getText(ast)==='onClick').initializer.expression.getText(ast);}
 ts.forEachChild(node,visit);
}visit(ast);
assert(action&&visible);
let queue=false,remoteCommands=0;
const onClick=new Function('setShowQueue','setLyricsMode','setShowLyricsPanel','return ('+action+')')(value=>queue=typeof value==='function'?value(queue):value,()=>remoteCommands++,()=>remoteCommands++);
const lyricsVisible=new Function('lyricsMode','showQueue','return '+visible);
onClick();assert(queue);assert.equal(remoteCommands,0,'opening queue never waits on TV presentation commands');assert.equal(lyricsVisible(true,queue),false,'the lyrics viewport cannot compete with the mobile queue');
onClick();assert.equal(queue,false);assert.equal(lyricsVisible(true,queue),true,'closing queue restores lyrics without a round trip');
console.log('PASS immediate local queue toggle and exclusive lyrics viewport while connected to TV');
