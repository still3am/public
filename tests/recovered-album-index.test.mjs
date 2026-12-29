import fs from "node:fs";
import assert from "node:assert/strict";
import {recoveredTags,withRecoveredAlbumMetadata} from "../src/lib/recoveredAlbums.js";
const canonical=JSON.parse(fs.readFileSync(new URL("../src/data/recoveredAlbumMetadata.json",import.meta.url)));
const compact=JSON.parse(fs.readFileSync(new URL("../src/data/recoveredAlbumIndex.json",import.meta.url)));
assert.deepEqual(Object.keys(compact.tracks),Object.keys(canonical),"every track key survives compression");
for(const id of Object.keys(canonical)){
 const track={id,is_published:true,approval_status:"approved"};
 assert.deepEqual(withRecoveredAlbumMetadata(track,compact),withRecoveredAlbumMetadata(track,canonical),"exact public album fields are preserved");
 const custom={...track,album_name:"Edited by listener"};
 assert.equal(withRecoveredAlbumMetadata(custom,compact),custom,"explicit edits always win");
}
assert.equal(recoveredTags(compact,"__proto__"),undefined);
assert.ok(Buffer.byteLength(JSON.stringify(compact))<Buffer.byteLength(JSON.stringify(canonical))*.5,"the runtime lookup is less than half the original bytes");
console.log("PASS complete, exact recovered album index and explicit overrides; no new metadata generated");
