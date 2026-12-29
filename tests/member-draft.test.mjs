import assert from 'node:assert/strict';
globalThis.sessionStorage={getItem(k){return this[k]||null},setItem(k,v){this[k]=v},removeItem(k){delete this[k]}};
const {readMemberDraft,saveMemberDraft,clearMemberDraft,clearMemberDrafts}=await import('../src/lib/memberDraft.js');
saveMemberDraft('support','a',{subject:'A',message:'Private text',email:'email',token:'t'});
assert.equal(readMemberDraft('support','a').message,'Private text');assert.equal(readMemberDraft('support','b').message,'');
saveMemberDraft('idea','a',{title:'Idea',category:'invalid'});assert.equal(readMemberDraft('idea','a').category,'feature');
clearMemberDraft('idea','a');assert.equal(readMemberDraft('idea','a').title,'');
clearMemberDrafts();assert.equal(readMemberDraft('support','a').message,'');
console.log('Account-scoped session drafts: restore, clear, and isolation passed.');
