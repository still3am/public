import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../src/components/Avatar.jsx",import.meta.url),"utf8");
const {avatarPictureKey,watchAvatarReconnect}=new Function(source.slice(source.indexOf("function avatarPictureKey("),source.indexOf("function AvatarPicture("))+";return {avatarPictureKey,watchAvatarReconnect};")();
test("resolved poster identity changes on source or profile changes",()=>{
 const a={id:"one",avatar_url:"/photo.jpg"};assert.notEqual(avatarPictureKey(a),avatarPictureKey({...a,id:"two"}));assert.notEqual(avatarPictureKey(a),avatarPictureKey({...a,avatar_url:"/different.jpg"}));assert.equal(avatarPictureKey(a),avatarPictureKey({...a,display_name:"New name"}));
});
test("GIF and video changes have independent state even with a shared poster",()=>{
 const a={id:"one",avatar_url:"/photo.jpg"};assert.notEqual(avatarPictureKey(a),avatarPictureKey({...a,avatar_gif_url:"/clip.gif"}));assert.notEqual(avatarPictureKey({...a,avatar_video_url:"/one.mp4"}),avatarPictureKey({...a,avatar_video_url:"/two.mp4"}));
});
test("public profile uses account identity rather than changing row identifier",()=>{
 const a={id:"row-1",user_id:"account",avatar_url:"/a"};assert.equal(avatarPictureKey(a),avatarPictureKey({...a,id:"row-2"}));assert.notEqual(avatarPictureKey(a),avatarPictureKey({...a,user_id:"another"}));
});
test("reconnect recovery is registered only for failed artwork",()=>{
 const t=new EventTarget();let n=0;assert.equal(watchAvatarReconnect(false,false,()=>n++,t),undefined);t.dispatchEvent(new Event("online"));assert.equal(n,0);
 for(const flags of [[true,false],[false,true],[true,true]]){const clean=watchAvatarReconnect(...flags,()=>n++,t);t.dispatchEvent(new Event("online"));clean();t.dispatchEvent(new Event("online"))}assert.equal(n,3)
});
test("resolved media key remounts error state without changing badge, fill or default",()=>{
 assert.match(source,/const resolved=withPresetAvatar\(user\)/);assert.match(source,/user=\{resolved\} key=\{avatarPictureKey\(resolved\)\}/);
 assert.match(source,/setFailed\(false\);setDefaultFailed\(false\)/);assert.match(source,/\[failed,defaultFailed\]/);
 assert.match(source,/borderRadius:"50%",overflow:"hidden"/);assert.match(source,/objectFit:"cover"/);assert.match(source,/default-headphones\.webp/);assert.match(source,/<ProfileBadge \{\.\.\.badgeProps\}/);assert.match(source,/if\(!badge\)return picture/);
});
