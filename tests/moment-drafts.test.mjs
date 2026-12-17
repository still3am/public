import assert from 'node:assert/strict';
import {scopeMomentDraft,isCurrentMomentOwner,getMomentDraft,keepMomentDraft,forgetMomentDraft} from '../src/lib/momentDrafts.js';

const file=new File(['synthetic content'],'photo.jpg',{type:'image/jpeg'});
const draft={requestId:'draft-fixture',style:'media',caption:'Draft caption',flow:false,lyricStyle:'classic',rights:true,duration:10,lifetime:'24h',
 track:{id:'published-song',title:'A Song',audio_url:'omitted',audio_file_uri:'omitted'},
 originals:[file],media:[{file,size:file.size,url:'blob:temporary',file_uri:'omitted',duration:0,type:'image'}]};
scopeMomentDraft('listener-a');
assert.ok(isCurrentMomentOwner('listener-a'));
assert.equal(keepMomentDraft('listener-b',draft),false);
assert.equal(keepMomentDraft('listener-a',draft),true);
const loaded=getMomentDraft('listener-a');
assert.equal(loaded.media[0].file,file);
assert.equal(loaded.originals[0],file);
assert.equal(loaded.flow,false);
assert.equal(loaded.rights,undefined);
assert.equal(loaded.media[0].url,undefined);
assert.equal(loaded.media[0].file_uri,undefined);
assert.equal(loaded.track.audio_url,undefined);
assert.equal(loaded.track.audio_file_uri,undefined);
assert.equal(getMomentDraft('listener-b'),null);
assert.equal(forgetMomentDraft('listener-a','not-this-post'),false);
assert.equal(forgetMomentDraft('listener-b',draft.requestId),false);
assert.equal(forgetMomentDraft('listener-a',draft.requestId),true);
assert.equal(getMomentDraft('listener-a'),null);
keepMomentDraft('listener-a',draft);
scopeMomentDraft(null);
assert.equal(getMomentDraft('listener-a'),null);
assert.equal(keepMomentDraft('listener-a',draft),false);
scopeMomentDraft('listener-a');
assert.equal(getMomentDraft('listener-a'),null,'signing back in cannot recover signed-out media');
keepMomentDraft('listener-a',draft);
scopeMomentDraft('listener-b');
assert.equal(getMomentDraft('listener-a'),null,'switching accounts releases the prior draft');
console.log('PASS session-only Moment drafts, local media, no saved consent or remote pointers, and account isolation');
