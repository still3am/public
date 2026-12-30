import assert from 'node:assert/strict';
import test from 'node:test';
import {createSupportScope,readTicketView,appendSupportPage} from '../src/lib/supportPresentation.js';
test('delayed request or receipt import cannot replace a newly chosen request',async()=>{
 const scope=createSupportScope(),old=scope.capture();let finish;
 const delayed=new Promise(resolve=>finish=resolve).then(()=>scope.isCurrent(old));
 scope.advance();const next=scope.capture();finish();
 assert.equal(await delayed,false);assert.equal(scope.isCurrent(next),true);
 scope.advance();assert.equal(scope.isCurrent(next),false);
});
test('old receipt with same ID and different capability cannot show previous message',()=>{
 const old={id:'a',token:'old'},fresh={id:'a',token:'new'};
 const view={receipt:old,ticket:{id:'a',message:'private'},error:''};
 assert.equal(readTicketView(view,old,'a','owner').ticket.message,'private');
 assert.equal(readTicketView(view,fresh,'a','owner').ticket,null);
 assert.equal(readTicketView(view,old,'b','owner').ticket,null);
 assert.equal(readTicketView({...view,ticket:{id:'b'}},old,'a','owner').ticket,null);
});
test('denied, transient and unconfirmed status are distinct',()=>{
 const receipt={id:'a'};
 assert.deepEqual(readTicketView(null,receipt,'',''),{ticket:null,error:'',retryable:false});
 assert.deepEqual(readTicketView({receipt,ticket:null,error:'denied'},receipt,'',''),{ticket:null,error:'denied',retryable:false});
 assert.equal(readTicketView({receipt,ticket:{id:'a'},error:'network',retryable:true},receipt,'','').retryable,true);
});
test('overlapping request pages never show duplicate rows',()=>{
 assert.deepEqual(appendSupportPage([{id:'a',status:'open'},{id:'b'}],[{id:'a',status:'answered'},{id:'c'},{id:'c'},null]),[{id:'a',status:'answered'},{id:'b'},{id:'c'}]);
});
