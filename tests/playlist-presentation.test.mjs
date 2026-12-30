import test from 'node:test';
import assert from 'node:assert/strict';
import {playlistSummary,playlistView,playlistQueueMatches} from '../src/lib/playlistPresentation.js';
const t=(id,duration_seconds,title=id,artist='Artist')=>({id,duration_seconds,title,artist});
test('summaries never treat unknown lengths or unavailable songs as complete totals',()=>{
 assert.equal(playlistSummary([t('a',180),t('b',120)],['a','b']),'2 songs · 5 min');
 assert.equal(playlistSummary([t('a',180),t('b',0),t('c',NaN),t('d',-3),t('e','60')],['a','b','c','d','e']),'5 songs · 3 min known');
 assert.equal(playlistSummary([t('a',180)],['a','b']),'1 song · 3 min known · 1 unavailable');
 assert.equal(playlistSummary([t('a',0)],['a']),'1 song · Duration unavailable');
 assert.equal(playlistSummary([],[]),'0 songs');
 assert.equal(playlistSummary([t('a',45)],['a']),'1 song · 45 sec');
 assert.equal(playlistSummary([t('a',3660)],['a']),'1 song · 1 hr 1 min');
});
test('duration sorts known titles before unknown in either direction, preserving original order',()=>{
 const rows=[t('unknown',0),t('long',120),t('missing',undefined),t('short',20),t('bad',Infinity)];
 assert.deepEqual(playlistView(rows,'','shortest').map(x=>x.id),['short','long','unknown','missing','bad']);
 assert.deepEqual(playlistView(rows,'','duration').map(x=>x.id),['long','short','unknown','missing','bad']);
 assert.equal(rows[0].id,'unknown');
});
test('accent insensitive and whitespace tolerant search',()=>{
 const rows=[t('a',20,'Ana','Beyoncé'),t('b',30,'Café  con Leche')];
 assert.deepEqual(playlistView(rows,' BEYONCE ','custom').map(x=>x.id),['a']);
 assert.deepEqual(playlistView(rows,'cafe con  leche','custom').map(x=>x.id),['b']);
});
test('shuffled playlist is active only for same exact multiset',()=>{
 const rows=[t('a',20),t('b',30),t('c',40)];
 assert.equal(playlistQueueMatches(rows,[rows[2],rows[0],rows[1]]),true);
 assert.equal(playlistQueueMatches(rows,[rows[0],rows[0],rows[1]]),false);
 assert.equal(playlistQueueMatches(rows,[...rows,t('d',40)]),false);
 assert.equal(playlistQueueMatches(rows,[]),false);
 assert.equal(playlistQueueMatches([rows[0],rows[0]],[rows[0],rows[0]]),true);
});
