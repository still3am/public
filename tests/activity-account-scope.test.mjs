import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {markAllNotificationQuery,markAllNotificationsRead,markNotificationRead} from '../src/lib/notificationRead.js';
test('read all scope excludes hidden Recap and future arrivals',()=>{
 const cutoff=new Date('2026-12-29T17:00:00Z');const query=markAllNotificationQuery('listener-a',cutoff);
 assert.deepEqual(query,{type:{$ne:'recap_ready'},user_id:'listener-a',read:false,created_date:{$lte:cutoff.toISOString()}});
 const released=markAllNotificationQuery('listener-b',new Date('2027-12-02T00:00:00Z'));
 assert.equal(released.user_id,'listener-b');assert.ok(released.$or);
});
test('foreign notification cannot be marked even from a stale UI callback',async()=>{
 let writes=0;
 const client={auth:{me:async()=>({id:'b'})},entities:{Notification:{get:async()=>({id:'private',user_id:'a',read:false}),updateMany:async()=>writes++}}};
 await assert.rejects(()=>markNotificationRead(client,'b','private'),/unavailable/);
 await assert.rejects(()=>markAllNotificationsRead(client,'a'),/account changed/);
 assert.equal(writes,0);
});
test('notification scope, optimistic races, parallel enrichment and individual read action',async()=>{
 const hook=await readFile(new URL('../src/hooks/useNotifications.js',import.meta.url),'utf8');
 const page=await readFile(new URL('../src/pages/Notifications.jsx',import.meta.url),'utf8');
 assert.ok(hook.includes('const own=!!user?.id&&owner===user.id')&&hook.includes('(own?notifications:[])'));
 assert.ok(hook.includes('if(mutation!==mutationVersion.current){refreshPending.current=true;return;}'));
 assert.ok(hook.includes('Promise.all([actorsRead,tracksRead,countRead])'));
 assert.ok(hook.includes('owner!==uid||account.current!==uid'));
 assert.ok(page.includes('queryState.uid===user?.id')&&page.includes('aria-label="Mark notification as read"'));
});
