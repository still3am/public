import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {THEME_PALETTES,profilePaletteMode,viewedProfilePalette,persistProfilePalette} from "../src/lib/themePalettes.js";

const profile={id:"owner",theme_palette:"Neon Orchid",visible:true};
const context={viewerId:"listener",targetId:"owner",active:true};
assert.equal(viewedProfilePalette(profile,context),"Neon Orchid");
assert.equal(viewedProfilePalette({...profile,theme_palette:"Soft Sage"},context),"Soft Sage");
for(const variant of [
 {...profile,theme_palette:"Original"}, {...profile,theme_palette:"not a palette"},
 {...profile,profile_private:true}, {...profile,visible:false}, {...profile,id:"wrong"}
]) assert.equal(viewedProfilePalette(variant,context),"Original");
assert.equal(viewedProfilePalette(profile,{...context,active:false}),null);
assert.equal(viewedProfilePalette(profile,{...context,viewerId:"owner"}),null);
assert.equal(viewedProfilePalette(null,context),"Original");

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

account={id:"owner"};row={id:"public-row",user_id:"owner",visible:true,theme_palette:"Original"};
client.entities.PublicProfile.update=async()=>{};
await assert.rejects(persistProfilePalette(client,"owner","Neon Orchid"),/was not confirmed/);
assert.equal(row.theme_palette,"Original");
client.entities.PublicProfile.update=async(_,patch)=>{Object.assign(row,patch);throw Error("lost response")};
assert.equal(await persistProfilePalette(client,"owner","Neon Orchid"),true,"Confirmed persistence despite lost response");

const schema=JSON.parse(readFileSync("base44/entities/PublicProfile.jsonc","utf8"));
const allowed=new Set([...THEME_PALETTES.light,...THEME_PALETTES.dark]);
assert.deepEqual(new Set(schema.properties.theme_palette.enum),allowed);
assert.deepEqual(schema.properties.theme_palette.rls.write,{"data.user_id":"{{user.id}}"});
const css=readFileSync("src/components/theme-palettes.css","utf8");
for(const name of allowed)if(profilePaletteMode(name))assert.ok(css.includes(`[data-public-palette="${name}"]`),name);
assert.ok(css.includes('html.dark[data-profile-palette-mode="light"]'));
assert.ok(css.includes('html:not(.dark)[data-profile-palette-mode="dark"]'));
const source=readFileSync("src/pages/Profile.jsx","utf8");
assert.match(source,/viewedProfilePalette\(profile,\{viewerId:me\?\.id,targetId,active:!isOwn&&isCurrentPage\}\)/);
assert.doesNotMatch(source,/document\.documentElement\.dataset\.publicPalette|setThemePaletteAccount/);
console.log("Profile palette: validation, scoped use, owner-only persistence, original reset, migration and no integration calls passed.");

// Exercise the real temporary scope logic without browser or SDK credentials.
const memory=new Map([["public-theme","dark"],["public-theme-palettes-migrated","1"],["public-theme-dark-palette:listener","Petrol Blue"],["public-theme-dark-palette:second","Copper Ember"]]);
const root={dataset:{},classList:{toggle(){}},style:{},removeAttribute(name){delete this.dataset[name==="data-public-palette"?"publicPalette":"profilePaletteMode"]}};
globalThis.document={documentElement:root};
globalThis.localStorage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)};
globalThis.window={localStorage:globalThis.localStorage,matchMedia:()=>({matches:true}),dispatchEvent(){}};
globalThis.CustomEvent=class {};
const themeSource=readFileSync("src/lib/useTheme.js","utf8")
 .replace(/^import \{useCallback[^;]+;$/m,"")
 .replace('"./themePalettes.js"',JSON.stringify(new URL("../src/lib/themePalettes.js",import.meta.url).href));
const {setThemePaletteAccount,activateViewedProfilePalette,getPersonalThemePalette}=await import("data:text/javascript;base64,"+Buffer.from(themeSource).toString("base64"));
setThemePaletteAccount("listener");
assert.equal(root.dataset.publicPalette,"Petrol Blue");
const closeNeutral=activateViewedProfilePalette("listener","Original");
assert.equal(root.dataset.publicPalette,undefined,"No-palette profile must not display visitor petrol blue");
assert.equal(getPersonalThemePalette(),"Petrol Blue");
const closeSage=activateViewedProfilePalette("listener","Soft Sage");
assert.equal(root.dataset.publicPalette,"Soft Sage");
assert.equal(root.dataset.profilePaletteMode,"light");
closeNeutral();
assert.equal(root.dataset.publicPalette,"Soft Sage","Old transition cleanup cannot clear the current profile");
assert.equal(memory.get("public-theme-dark-palette:listener"),"Petrol Blue");
closeSage();
assert.equal(root.dataset.publicPalette,"Petrol Blue","Leaving profile restores visitor's own palette");
assert.equal(root.dataset.profilePaletteMode,undefined);
const closeOldAccount=activateViewedProfilePalette("listener","Neon Orchid");
setThemePaletteAccount("second");
assert.equal(root.dataset.publicPalette,"Copper Ember","Account switch cannot inherit visited profile");
closeOldAccount();
assert.equal(root.dataset.publicPalette,"Copper Ember");
console.log("Full route palette restoration, neutral visitors, cross-mode presentation, owner confirmation and account isolation passed.");
