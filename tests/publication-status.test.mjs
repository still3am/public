import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readOwnPublicationIndex,publicationStatusRow,PUBLICATION_STATUS_FIELDS} from '../src/lib/publicationStatus.js';
const row=(extra={})=>({id:'latest',owner_id:'owner',source_track_id:'track',status:'pending',review_note:'',snapshot:{audio_file_uri:'never-retain'},review_lock:'private',...extra});
test('one paginated owner-only native status index selects newest and excludes protected fields',async()=>{
 let reads=[],me=0;
 const client={auth:{me:async()=>{me++;return {id:'owner',role:'admin'}}},entities:{CatalogSubmission:{filter:async(query,options)=>{reads.push({query,options});return options.cursor?{items:[row({id:'older',status:'approved'}),row({id:'other',source_track_id:'another',status:'withdrawn'})],has_more:false}:{items:[row()],has_more:true,next_cursor:'two'};}}}};
 const result=await readOwnPublicationIndex(client,'owner');
 assert.equal(me,2);assert.equal(reads.length,2);
 for(const read of reads){assert.deepEqual(read.query,{owner_id:'owner'});assert.equal(read.options.limit,200);assert.equal(read.options.sort,'-created_date');assert.deepEqual(read.options.fields,PUBLICATION_STATUS_FIELDS);assert(!read.options.fields.includes('snapshot'))}
 assert.equal(result.get('track').id,'latest');assert.equal(result.get('track').status,'pending');assert.equal(result.get('another').status,'withdrawn');assert(!('snapshot' in result.get('track')));assert(!('review_lock' in result.get('track')));
});
test('account change before or during read fails closed even for an admin',async()=>{
 let reads=0,uid='other';
 const client={auth:{me:async()=>({id:uid,role:'admin'})},entities:{CatalogSubmission:{filter:async()=>{reads++;uid='other';return [row()]}}}};
 await assert.rejects(readOwnPublicationIndex(client,'owner'),/account changed/i);assert.equal(reads,0);
 uid='owner';await assert.rejects(readOwnPublicationIndex(client,'owner'),/account changed/i);assert.equal(reads,1);
});
test('foreign or malformed review rows cannot be treated as not submitted',async()=>{
 const client={auth:{me:async()=>({id:'owner'})},entities:{CatalogSubmission:{filter:async()=>[row({owner_id:'other'})]}}};
 await assert.rejects(readOwnPublicationIndex(client,'owner'),/could not be verified/);
 assert.equal(publicationStatusRow(row({status:'unknown'}),'owner','track'),null);
 assert.equal(publicationStatusRow(row(),'owner','other-track'),null);
 assert.equal(publicationStatusRow(row(),'other','track'),null);
 assert.equal(publicationStatusRow(row({status:'approved'}),'owner','track').status,'approved');
});
test('native index only replaces reads, server actions and rights remain required',async()=>{
 const schema=JSON.parse(await readFile(new URL('../base44/entities/CatalogSubmission.jsonc',import.meta.url),'utf8'));
 assert.deepEqual(schema.rls.read.$or[0],{'data.owner_id':'{{user.id}}'});
 for(const action of ['create','update','delete'])assert.deepEqual(schema.rls[action],{user_condition:{role:'admin'}});
 const page=await readFile(new URL('../src/pages/MyUploads.jsx',import.meta.url),'utf8');
 const button=await readFile(new URL('../src/components/upload/PublicSubmitButton.jsx',import.meta.url),'utf8');
 const hook=await readFile(new URL('../src/hooks/usePublicationIndex.js',import.meta.url),'utf8');
 assert.match(page,/usePublicationIndex\(owner,!!uploads\?\.some/);assert.match(page,/statusReady=\{publication.ready&&!publication.error&&!publication.loading\}/);
 assert.doesNotMatch(button,/action:'submissions'/);assert.match(button,/functions.invoke\('mediaLibrary'/);
 assert.match(button,/!rights\|\|missing.length/);assert.match(button,/!statusReady/);assert.match(button,/onReconcile/);assert(!button.includes('entities.CatalogSubmission.create'));
 assert.match(hook,/request===version.current&&account.current===uid&&active.current/);
});
