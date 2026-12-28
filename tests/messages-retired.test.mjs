import assert from 'node:assert/strict';
import fs from 'node:fs';
const root=new URL('../',import.meta.url);
const read=path=>fs.readFileSync(new URL(path,root),'utf8');
for(const path of ['src/pages/Messages.jsx','src/pages/public-messages.css','src/pages/messages-classic.css','src/components/messages/MessageEntry.jsx','src/components/messages/MessageShareProvider.jsx','src/lib/messagesApi.js','src/hooks/useMessagesUnread.js','base44/actors/PublicMessages/entry.ts','base44/functions/messages/entry.ts']){
 assert.equal(fs.existsSync(new URL(path,root)),false,path+' must remain removed');
}
for(const path of ['src/App.jsx','src/components/Layout.jsx','src/components/Sidebar.jsx','src/components/MobileTabBar.jsx','src/components/MobileMoreSheet.jsx','src/pages/Home.jsx','src/pages/Profile.jsx','src/components/profile/RestrictedProfile.jsx','src/lib/shareLink.js','src/lib/shareTrack.js','src/pages/AlbumDetail.jsx']){
 assert.doesNotMatch(read(path),/\/messages\b|MessageEntry|MessageShareProvider|useMessagesUnread|public:share-content|publicShare/);
}
// Historical user data remains private and can still be cleaned up on account deletion.
for(const name of ['Message','Conversation','MessagePreference','MessageTyping']){
 const {rls}=JSON.parse(read('base44/entities/'+name+'.jsonc'));
 assert.equal(rls.read,false,name+' must not be readable by app users');
 for(const key of ['create','update','delete'])assert.deepEqual(rls[key],{$and:[{user_condition:{role:'admin'}},{user_condition:{role:'user'}}]});
}
const gateway=read('base44/functions/securityGateway/entry.ts');
assert.doesNotMatch(gateway,/'Message','Conversation'|entity==='Message'|entity==='Conversation'/);
assert.match(gateway,/if\(!entities\.includes\(entity\)\)/);
assert.match(read('base44/functions/deleteMyAccount/entry.ts'),/MessagePreference:\{user_id:id\},MessageTyping:\{user_id:id\}/);
console.log('PASS retired messaging UI, endpoints, data access and retained deletion lifecycle');
