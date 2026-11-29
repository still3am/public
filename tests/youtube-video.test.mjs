import assert from 'node:assert/strict';
import fs from 'node:fs';
const {isYoutubeVideoId,parseYoutubeVideoUrl,youtubeEmbedUrl,youtubeWatchUrl,youtubeThumbnail,youtubeIdFromRelations,musicVideoRecordingIds}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('src/lib/youtubeVideo.js','utf8')).toString('base64'));

const id='dQw4w9WgXcQ';
assert.equal(isYoutubeVideoId(id),true);
assert.equal(isYoutubeVideoId('dQw4w9WgXc'),false);
assert.equal(isYoutubeVideoId('dQw4w9WgXcQQ'),false);
assert.equal(isYoutubeVideoId('dQw4w9WgX Q'),false);
assert.equal(isYoutubeVideoId(''),false);
assert.equal(isYoutubeVideoId(undefined),false);

assert.equal(parseYoutubeVideoUrl('https://www.youtube.com/watch?v='+id),id);
assert.equal(parseYoutubeVideoUrl('https://youtu.be/'+id),id);
assert.equal(parseYoutubeVideoUrl('https://m.youtube.com/watch?v='+id+'&t=30s'),id);
assert.equal(parseYoutubeVideoUrl('https://www.youtube.com/shorts/'+id),id);
assert.equal(parseYoutubeVideoUrl('https://www.youtube.com/embed/'+id),id);
assert.equal(parseYoutubeVideoUrl('https://www.youtube.com/live/'+id),id);
assert.equal(parseYoutubeVideoUrl('https://www.youtube.com/channel/UCuAXFkgsw1L7xaCfnd5JJOw'),'');
assert.equal(parseYoutubeVideoUrl('https://www.youtube.com/playlist?list=PL1234567890'),'');
assert.equal(parseYoutubeVideoUrl('https://open.spotify.com/track/abc'),'');
assert.equal(parseYoutubeVideoUrl('javascript:alert(1)'),'');
assert.equal(parseYoutubeVideoUrl('https://www.youtube.com.evil.example/watch?v='+id),'');
assert.equal(parseYoutubeVideoUrl('https://user:pass@www.youtube.com/watch?v='+id),'');

assert.equal(youtubeEmbedUrl(id),'https://www.youtube-nocookie.com/embed/'+id+'?rel=0&modestbranding=1&playsinline=1');
assert.equal(youtubeEmbedUrl('nope'),'');
assert.equal(youtubeWatchUrl(id),'https://www.youtube.com/watch?v='+id);
assert.equal(youtubeWatchUrl('nope'),'');
assert.equal(youtubeThumbnail(id),'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg');

// Audio-only streaming links are never treated as videos.
const audioOnly=[{type:'free streaming',url:{resource:'https://www.youtube.com/watch?v='+id},attributes:['audio']}];
assert.equal(youtubeIdFromRelations(audioOnly,{requireVideoAttribute:true}),'');
assert.equal(youtubeIdFromRelations([{type:'free streaming',url:{resource:'https://open.spotify.com/track/abc'},attributes:['video']}],{requireVideoAttribute:true}),'');
assert.equal(youtubeIdFromRelations([{type:'free streaming',url:{resource:'https://www.youtube.com/watch?v='+id},attributes:['video']}],{requireVideoAttribute:true}),id);
assert.equal(youtubeIdFromRelations([{type:'free streaming',url:{resource:'https://www.youtube.com/watch?v='+id}}]),id);

const videoId='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
assert.deepEqual(musicVideoRecordingIds([{type:'music video',recording:{id:videoId}},{type:'remix',recording:{id:'11111111-2222-3333-4444-555555555555'}},{type:'music video',recording:{id:'not-a-uuid'}}]),[videoId]);
assert.deepEqual(musicVideoRecordingIds([{type:'music video',recording:{id:videoId}},{type:'music video',recording:{id:'11111111-2222-3333-4444-555555555555'}},{type:'music video',recording:{id:'99999999-2222-3333-4444-555555555555'}}]),[videoId,'11111111-2222-3333-4444-555555555555']);

// The field is persisted through the gateway allowlist and validated there.
const gateway=fs.readFileSync('base44/functions/securityGateway/entry.ts','utf8');
assert.ok(/editableTrack = \[[^\]]*'music_video_youtube_id'/.test(gateway));
assert.ok(gateway.includes("content.music_video_youtube_id"));
assert.ok(gateway.includes('/^[A-Za-z0-9_-]{11}$/'));
const schema=JSON.parse(fs.readFileSync('base44/entities/Track.jsonc','utf8'));
assert.equal(schema.properties.music_video_youtube_id.type,'string');
assert.equal(schema.properties.music_video_youtube_id.rls,undefined);
console.log('PASS YouTube id validation, link parsing, video-only relations, gateway allowlist and schema field');