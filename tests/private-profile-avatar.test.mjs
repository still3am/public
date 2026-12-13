import assert from 'node:assert/strict';
import fs from 'node:fs';
import {withPresetAvatar} from '../src/lib/nativeAvatar.js';
import {AVATAR_PRESETS} from '../src/lib/avatarPresets.js';

let account,mirror,blocks=[];
globalThis.__profileTest={
 auth:{me:async()=>({id:'viewer'})},
 asServiceRole:{entities:{
  User:{filter:async()=>[account]},
  PublicProfile:{filter:async()=>({items:[mirror]})},
  Block:{filter:async query=>blocks.filter(row=>query.$or.some(pair=>pair.user_id===row.user_id&&pair.blocked_user_id===row.blocked_user_id))}
 }}
};
const code=fs.readFileSync('base44/functions/usersByIds/entry.ts','utf8')
 .replace(/^import .*createClientFromRequest.*$/m,'const createClientFromRequest=()=>globalThis.__profileTest;');
const handler=(await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default;
async function lookup(fields,saved={}){
 account={id:'artist',display_name:'3AM',email:'hidden',bio:'hidden',top_track_ids:['secret'],...fields};
 mirror={id:'row',user_id:account.id,visible:true,profile_private:true,...saved};
 const response=await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({ids:['artist']})}));
 assert.equal(response.status,200);
 const [profile]=(await response.json()).users;
 if(!profile)return null;
 assert.equal(profile.profile_private,true);
 const allowed=['id','username','display_name','avatar_url','avatar_preset','avatar_gif_url','avatar_video_url','profile_private'];
 assert.ok(Object.keys(profile).every(key=>allowed.includes(key)));
 return withPresetAvatar(profile);
}
const preset=AVATAR_PRESETS[0].url;
assert.equal((await lookup({avatar_preset:preset,avatar_url:'old.jpg'})).avatar_url,preset);
assert.equal((await lookup({avatar_url:'now.jpg'},{avatar_url:'old.jpg'})).avatar_url,'now.jpg');
for(const key of ['avatar_gif_url','avatar_video_url']){
 assert.equal((await lookup({avatar_url:'a.jpg',[key]:'motion'}))[key],'motion');
 assert.equal((await lookup({avatar_url:'a.jpg'},{avatar_url:'a.jpg',[key]:'motion'}))[key],'motion');
 assert.ok(!(await lookup({avatar_url:'b.jpg'},{avatar_url:'a.jpg',[key]:'old'}))[key]);
 assert.ok(!(await lookup({avatar_url:'a.jpg',[key]:''},{avatar_url:'a.jpg',[key]:'old'}))[key]);
}
assert.equal((await lookup({},{avatar_url:'poster.jpg',avatar_video_url:'video.mp4'})).avatar_video_url,'video.mp4');
assert.ok(!(await lookup({avatar_url:''},{avatar_url:'old.jpg'})).avatar_url);
for(const [user_id,blocked_user_id] of [['viewer','artist'],['artist','viewer']]){
 blocks=[{user_id,blocked_user_id}];
 assert.equal(await lookup({avatar_url:'hidden.jpg'}),null);
}
console.log('PASS private photos, presets, GIFs, videos, removals and blocks');

// Exercise the browser lookup against the handler, including a stale visible mirror.
globalThis.window = new EventTarget();
let calls = 0;
globalThis.__lookupClient = {
  entities: { PublicProfile: { filter: async () => [mirror, {user_id:'other',display_name:'Other'}] } },
  functions: { invoke: async (name, body) => {
    calls++;
    assert.equal(name,'usersByIds');
    assert.deepEqual(body.ids,['artist']);
    const result = await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify(body)}));
    return {data:await result.json()};
  } }
};
const lookupCode = fs.readFileSync('src/lib/userLookup.js','utf8')
  .replace('./nativeAvatar.js',new URL('../src/lib/nativeAvatar.js',import.meta.url).href)
  .replace(/import \{ base44 \}[^;]*;/,'const base44=globalThis.__lookupClient;');
const {getUsersByIds,getCachedUser} = await import('data:text/javascript;base64,'+Buffer.from(lookupCode).toString('base64'));
blocks=[];
for (const media of [{avatar_url:'new.jpg'}, {avatar_url:'still.jpg',avatar_video_url:'new.mp4'}, {avatar_url:'still.jpg',avatar_gif_url:'new.gif'}, {avatar_url:''}, {avatar_preset:preset}]) {
  const expected = await lookup(media,{avatar_url:'stale.jpg',bio:'private'});
  const [other,actual] = await getUsersByIds(['other','artist'],{fresh:true});
  assert.equal(other.id,'other');
  assert.deepEqual(actual,expected);
  assert.deepEqual(getCachedUser('artist'),expected);
}
blocks=[{user_id:'artist',blocked_user_id:'viewer'}];
assert.deepEqual(await getUsersByIds(['artist'],{fresh:true}),[]);
assert.equal(getCachedUser('artist'),null);
assert.equal(calls,6);
console.log('PASS private avatar refresh through browser lookup and cache');
