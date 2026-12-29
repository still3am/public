import test from 'node:test';import assert from 'node:assert/strict';import postcss from 'postcss';import {readFile} from 'node:fs/promises';
test('labelled queue Add music is compact and lacks the circular halo, with keyboard focus retained',async()=>{
 const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
 const [halo,release,queue]=await Promise.all(['src/halo-buttons.css','src/release.css','src/components/QueuePanel.jsx'].map(read));
 assert.ok(!halo.includes('.pm-queue-add'));
 assert.equal(queue.match(/className="pm-queue-add" data-halo="off"/g).length,2);
 let shape;postcss.parse(release).walkRules('.queue-panel button.pm-queue-add',r=>{shape={};r.walkDecls(d=>shape[d.prop]=d.value)});
 assert.equal(shape['aspect-ratio'],'auto');assert.equal(shape.height,'44px');assert.equal(shape.border,'0');assert.equal(shape['box-shadow'],'none');assert.equal(shape.display,'inline-flex');assert.ok(release.includes('button.pm-queue-add:focus-visible'));
 postcss.parse(halo);
});
