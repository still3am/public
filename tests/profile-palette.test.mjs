import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {THEME_PALETTES,profilePaletteMode,viewedProfilePalette,persistProfilePalette} from "../src/lib/themePalettes.js";

const profile={id:"owner",theme_palette:"Neon Orchid",visible:true};
const context={viewerId:"listener",targetId:"owner",active:true};
assert.deepEqual(viewedProfilePalette(profile,context),{"data-public-palette":"Neon Orchid","data-profile-palette-mode":"dark"});
assert.deepEqual(viewedProfilePalette({...profile,theme_palette:"Soft Sage"},context),{"data-public-palette":"Soft Sage","data-profile-palette-mode":"light"});
for(const variant of [
 {...profile,theme_palette:"Original"}, {...profile,theme_palette:"not a palette"},
 {...profile,profile_private:true}, {...profile,visible:false}, {...profile,id:"wrong"}
]) assert.deepEqual(viewedProfilePalette(variant,context),{});
assert.deepEqual(viewedProfilePalette(profile,{...context,active:false}),{});
assert.deepEqual(viewedProfilePalette(profile,{...context,viewerId:"owner"}),{});

let account={id:"owner"}, row={id:"public-row",user_id:"owner",visible:true},writes=[];
const client={auth:{me:async()=>account},entities:{PublicProfile:{
 filter:async (q,sort,limit)=>{assert.deepEqual(q,{user_id:"owner",visible:true});assert.equal(sort,"-updated_date");assert.equal(limit,1);return [row];},
 update:async (id,patch)=>{assert.equal(id,"public-row");writes.push(patch);Object.assign(row,patch);}
}},functions:{invoke:()=>assert.fail("Palette changes must not invoke a metered function")}};
assert.equal(await persistProfilePalette(client,"owner","Neon Orchid",{onlyIfUnset:true}),true);
assert.deepEqual(writes,[{theme_palette:"Neon Orchid"}]);
assert.equal(await persistProfilePalette(client,"owner","Soft Sage",{onlyIfUnset:true}),true);
assert.equal(writes.length,1,"Existing remote preference is never overwritten on login");
assert.equal(await persistProfilePalette(client,"owner","Soft Sage"),true);
assert.deepEqual(writes.at(-1),{theme_palette:"Soft Sage"});
assert.equal(await persistProfilePalette(client,"owner","Original"),true);
assert.deepEqual(writes.at(-1),{theme_palette:"Original"});
assert.equal(await persistProfilePalette(client,"owner","Invalid"),false);
assert.equal(await persistProfilePalette(client,"owner","Soft Sage",{current:()=>false}),false);
account={id:"visitor"};
assert.equal(await persistProfilePalette(client,"owner","Soft Sage"),false);
account={id:"owner"};row={id:"public-row",user_id:"other",visible:true};
assert.equal(await persistProfilePalette(client,"owner","Soft Sage"),false);
assert.equal(writes.length,3);

const schema=JSON.parse(readFileSync("base44/entities/PublicProfile.jsonc","utf8"));
const allowed=new Set([...THEME_PALETTES.light,...THEME_PALETTES.dark]);
assert.deepEqual(new Set(schema.properties.theme_palette.enum),allowed);
assert.deepEqual(schema.properties.theme_palette.rls.write,{"data.user_id":"{{user.id}}"});
const css=readFileSync("src/components/theme-palettes.css","utf8");
for(const name of allowed)if(profilePaletteMode(name))assert.ok(css.includes(`[data-public-palette="${name}"]`),name);
assert.ok(css.includes('html.dark .profile-page[data-profile-palette-mode="light"]'));
assert.ok(css.includes('html:not(.dark) .profile-page[data-profile-palette-mode="dark"]'));
const source=readFileSync("src/pages/Profile.jsx","utf8");
assert.match(source,/viewedProfilePalette\(profile, \{viewerId:me\?\.id, targetId, active:isCurrentPage\}\)/);
assert.doesNotMatch(source,/document\.documentElement\.dataset\.publicPalette|setThemePaletteAccount/);
console.log("Profile palette: validation, scoped use, owner-only persistence, original reset, migration and no integration calls passed.");
