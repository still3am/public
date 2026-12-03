import assert from 'node:assert/strict';
import {serviceNotificationLink} from '../src/lib/serviceNotificationLink.js';
assert.deepEqual(serviceNotificationLink({type:'music_request_available',track_id:'song-123',target_path:'/suggestions'}),{to:'/track/song-123',label:'Listen on PUBLIC'});
assert.deepEqual(serviceNotificationLink({type:'music_request_available',track_id:'https://evil.example'}),{to:'/music-requests',label:'View music requests'});
assert.equal(serviceNotificationLink({type:'support_reply',target_path:'/support?ticket=id'}).to,'/support?ticket=id');
assert.equal(serviceNotificationLink({type:'support_reply',target_path:'//evil.example'}).to,'/support');
assert.equal(serviceNotificationLink({type:'suggestion_shipped',target_path:'/suggestions?idea=id'}).to,'/suggestions?idea=id');
assert.equal(serviceNotificationLink({type:'track_shared',track_id:'song'}),null);
console.log('PASS music availability notices open the song and existing service notices preserve safe destinations');

assert.deepEqual(serviceNotificationLink({type:'music_request_available',target_path:'/music-requests#request-abc'}),{to:'/music-requests?view=following#request-abc',label:'View playlist songs'});
assert.equal(serviceNotificationLink({type:'music_request_available',target_path:'https://evil.test/'}).to,'/music-requests');

assert.equal(serviceNotificationLink({type:'music_request_available',target_path:'/music-requests?view=following#request-abc'}).to,'/music-requests?view=following#request-abc');

assert.deepEqual(serviceNotificationLink({type:'music_request_new',target_path:'/music-requests?request='+'a'.repeat(64)}),{to:'/music-requests?request='+'a'.repeat(64),label:'View music request'});
assert.equal(serviceNotificationLink({type:'music_request_new',target_path:'https://evil.test'}).to,'/music-requests');

assert.deepEqual(serviceNotificationLink({type:'recap_ready',target_path:'/recap/year/2026'}),{to:'/recap/2026',label:'View Recap'});
assert.deepEqual(serviceNotificationLink({type:'recap_ready',target_path:'/recap/2026'}),{to:'/recap/2026',label:'View Recap'});
assert.equal(serviceNotificationLink({type:'recap_ready',target_path:'//example.test/recap/2026'}),null);
