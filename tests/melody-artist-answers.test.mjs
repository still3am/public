import assert from "node:assert/strict";
import { artistQuestion, artistAnswer, rememberArtistSongs } from "../src/lib/melodyArtistAnswers.js";
const context = rememberArtistSongs({name:"A", biography:"A makes soul music. More here.", catalogComplete:true}, [
  {track:{title:"Solo",play_count:30,audio_url:"secret"}, role:"lead"},
  {track:{title:"Duet",play_count:5}, role:"appearance"},
]);
const reply = command => artistAnswer(context, artistQuestion(command));
assert.equal(reply("who's this artist").text, "A makes soul music.");
assert.equal(reply("their top songs").tracks[0].title, "Solo");
assert.deepEqual(reply("what songs is she featured on").tracks.map(t=>t.title), ["Duet"]);
assert.equal(reply("my top songs"),null);
assert.equal(reply("what is playing"),null);
assert.ok(!JSON.stringify(context).includes("secret"));
context.catalogComplete=false;
assert.doesNotMatch(reply("where should i start").text,/by plays/i);
assert.equal(artistAnswer({}, "intro"),null);
