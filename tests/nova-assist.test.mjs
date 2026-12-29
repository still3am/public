import assert from "node:assert/strict";
import {activeNovaSession,validNovaAction,sessionDraft,eligibleNovaActions,validAutomaticNovaAction,validNovaMomentAction,explicitMomentRequest} from "../src/lib/novaAssist.js";
import {novaDraft} from "../src/lib/novaInbox.js";
const user={id:"6a820770d8dcb6b31e91d563",role:"admin"},now=Date.now();
const session={...sessionDraft(user,"/profile/private-id",520,now,"session-key-abcdefgh"),id:"s",created_by_id:user.id};
const action={id:"a",session_id:"s",recipient_id:user.id,created_by_id:"6b32b2c006ef913fe27916c9",kind:"navigate",status:"proposed",target_route:"/search",expires_at:new Date(now+10000).toISOString()};
assert.equal(activeNovaSession(session,user,now),true);
assert.equal(session.page_path,"/profile");assert.equal(session.viewport,"phone");
assert.equal(validNovaAction(action,session,user,now),true);
for(const override of [{target_route:"https://example.invalid"},{target_route:"/profile/private-id"},{created_by_id:user.id},{recipient_id:"other"},{session_id:"other"},{expires_at:new Date(now-1).toISOString()},{status:"applied"},{kind:"script"}])assert.equal(validNovaAction({...action,...override},session,user,now),false);
assert.equal(validNovaAction(action,{...session,status:"ended"},user,now),false);
assert.equal(validNovaAction(action,{...session,created_by_id:"other"},user,now),false);
assert.equal(validNovaAction(action,session,{...user,role:"user"},now),false);
assert.equal(eligibleNovaActions([action,{...action,id:"b",target_route:"/evil"}],session,user,now).length,1);
const draft=novaDraft("review",user.id,"test-key","/connect/private-code",{screenshotExpected:true,assistSessionId:"s",viewport:"phone"});
assert.equal(draft.context_path,"/connect");assert.equal(draft.screenshot_expected,true);assert.equal(draft.assist_session_id,"s");assert.equal(draft.context_viewport,"phone");
console.log("PASS guided nav scope, revocation, expiry, safe route, immutable creator, minimized screenshot request");

assert.equal(session.mode,"takeover");assert.equal(validAutomaticNovaAction(action,session,user,now),true);assert.equal(validAutomaticNovaAction(action,{...session,mode:"guided"},user,now),false);assert.equal(validAutomaticNovaAction({...action,target_route:"https://example.invalid"},session,user,now),false);assert.equal(validAutomaticNovaAction(action,{...session,status:"ended"},user,now),false);console.log("PASS explicit takeover mode, legacy consent and safe-route restrictions");

const moment={...action,id:"moment-action-123",kind:"publish_song_moment",target_route:"/moments",track_id:"track-abcdefgh",request_id:"request-abcdefgh",caption:"Current mood"};const req={id:moment.request_id,requester_id:user.id,created_by_id:user.id,assist_session_id:session.id,status:"acknowledged",body:"post something on momets"};assert.equal(validNovaMomentAction(moment,session,user,now),true);assert.equal(validAutomaticNovaAction(moment,{...session,mode:"guided"},user,now),false);assert.equal(explicitMomentRequest(req,moment,session,user),true);assert.equal(explicitMomentRequest({...req,body:"hey"},moment,session,user),false);assert.equal(explicitMomentRequest({...req,created_by_id:"other"},moment,session,user),false);assert.equal(explicitMomentRequest({...req,assist_session_id:"wrong"},moment,session,user),false);assert.equal(validNovaMomentAction({...moment,caption:"arbitrary text"},session,user,now),false);console.log("PASS song Moment requires exact owner-authored request and existing native service");
