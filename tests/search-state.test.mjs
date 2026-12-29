import test from 'node:test';
import assert from 'node:assert/strict';
import {searchKey,pendingSearch,searchStateFor,EMPTY_SEARCH} from '../src/lib/searchState.js';
test('changing a term or account never presents an earlier result as the current search',()=>{
 const old=searchKey('listenerA','all','moon'),next=searchKey('listenerA','all','sun'),other=searchKey('listenerB','all','moon');
 const completed={key:old,results:{tracks:[{id:'private-to-A'}]},searching:false,failed:true,peopleFailed:true};
 assert.equal(searchStateFor(completed,old,'moon'),completed);
 for(const key of [next,other]){let result=searchStateFor(completed,key,'sun');assert.equal(result.searching,true);assert.equal(result.results,EMPTY_SEARCH);assert.equal(result.failed,false)}
 const cached={tracks:[{id:'exact-term'}]};assert.equal(searchStateFor(completed,next,'sun',cached).results,cached);
 assert.equal(pendingSearch(searchKey('listenerA','all',''),'').searching,false);
});