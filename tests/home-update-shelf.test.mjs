import test from "node:test";
import assert from "node:assert/strict";
import {latestHomeUpdate,orderHomeUpdatePeople,visiblePublicMomentDates,homeMomentAge,homeViewerSnapshot} from "../src/lib/homeUpdateShelf.js";
import {readFileSync} from "node:fs";
const now=Date.parse("2027-01-01T21:00:00Z"),day=86400000,at=offset=>new Date(now+offset).toISOString(),read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("latest note and Moment posters move forward together; owner stays first",()=>{
 const people=[{user_id:"silent",posts:[]},{user_id:"older",posts:[{created_date:at(-600000)}],has_unseen:true},{user_id:"me",posts:[]},{user_id:"newnote",posts:[],note:{expires_at:at(day-60000)}},{user_id:"fresh",posts:[{created_date:at(-120000)}]},{user_id:"expired",posts:[],note:{expires_at:at(-1)}}];
 assert.deepEqual(orderHomeUpdatePeople(people,"me",now).map(p=>p.user_id),["me","newnote","fresh","older","silent","expired"]);
 assert.equal(latestHomeUpdate(people[3],now),now-60000);
 assert.equal(latestHomeUpdate(people[5],now),0);
 assert.equal(people[0].user_id,"silent");
});
test("public age uses known visible permanent posts only, not logins, expired or protected Moments",()=>{
 const record=(user_id,offset,extra={})=>({user_id,status:"published",lifetime:"keep",created_date:at(offset),...extra});
 const dates=visiblePublicMomentDates([record("friend",-9*day),record("friend",-8*day),record("hidden",-9*day),record("temp",-8*day,{lifetime:"24h"}),record("protected",-8*day,{media:[{file_uri:"private"}]}),record("private",-8*day,{visibility:"private"}),record("sample",-8*day,{sample_author_name:"Demo"}),record("recent",-day),record("deleted",-8*day,{status:"deleted"}),record("future",day)],["friend","temp","protected","private","sample","recent","deleted","future"],now);
 assert.equal(homeMomentAge({user_id:"friend",posts:[]},dates,now),8);
 for(const id of ["hidden","temp","protected","private","sample","recent","deleted","future","unknown"])assert.equal(homeMomentAge({user_id:id,posts:[]},dates,now),null);
 assert.equal(homeMomentAge({user_id:"friend",posts:[{created_date:at(-1000)}]},dates,now),null);
 assert.equal(homeMomentAge({user_id:"friend",note:{id:"active"}},dates,now),null);
 assert.equal(homeMomentAge({user_id:"friend"},dates,now,false),null);
});
test("public history read is viewer scoped, bounded and never queries login activity",()=>{
 const api=read("src/lib/momentsApi.js"),home=read("src/components/moments/HomeMomentBubbles.jsx");
 assert.ok(api.includes('follows.has(id)&&!blocked.has(id)'));
 assert.ok(api.includes('visible:true'));
 assert.ok(api.includes('status:"published",lifetime:"keep"'));
 assert.ok(api.includes('limit:300'));
 assert.ok(api.includes('nativePartial:true'));
 assert.ok(home.includes('homeViewerSnapshot(followedProfileSnapshot,uid)'));
 assert.ok(home.includes('homeViewerSnapshot(history,uid,historyKey)'));
 assert.ok(home.includes('!shelf?.partial'));
 assert.ok(home.includes('orderHomeUpdatePeople(people,uid,now)'));
 assert.ok(home.includes('Last kept post'));
 assert.ok(home.includes('const blurred=days!==null&&canBlurAge'));
 assert.ok(!api.includes("last_login")&&!home.includes("last_active"));
});

test("retained profile, post history and shelf snapshots cannot cross accounts or follow sets",()=>{
 const old={viewer:"a",key:"friend",rows:[{user_id:"friend",author:{avatar_url:"test-avatar"}}],dates:{friend:now-12*day}};
 assert.equal(homeViewerSnapshot(old,"a","friend"),old);
 for(const viewer of ["b",null,undefined,""])assert.equal(homeViewerSnapshot(old,viewer,"friend"),null);
 assert.equal(homeViewerSnapshot(old,"a",""),null);
 assert.equal(homeViewerSnapshot(old,"a","other"),null);
 assert.equal(homeViewerSnapshot(null,undefined),null);
 const delayedA=old;
 assert.equal(homeViewerSnapshot(delayedA,"b")?.rows,undefined);
 assert.equal(homeViewerSnapshot(delayedA,"b","friend")?.dates,undefined);
 const home=read("src/components/moments/HomeMomentBubbles.jsx");
 assert.ok(home.includes("setHistory(null);try{"));
 assert.ok(home.includes("active&&stamp===version"));
});
