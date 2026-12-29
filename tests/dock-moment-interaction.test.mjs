import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=path=>fs.readFileSync(path,'utf8');
const css=read('src/components/rail-dock.css'),dock=read('src/components/useRailDock.js'),sidebar=read('src/components/Sidebar.jsx');
for(const edge of ['left','right']){
 assert.match(css,new RegExp('data-docked='+edge+'[^\\n]*app-content:not\\(\\.artwork-content\\)\\{'));
 assert.match(css,new RegExp('padding-'+edge+':max\\(var\\(--app-gutter\\),84px\\)'));
}
assert.match(sidebar,/className="mini-rail-links"/);
assert.doesNotMatch(dock,/querySelector\([^)]*desktop-sidebar-nav/);
assert.match(dock,/\[edge,pathname\]/);
assert.match(dock,/document\.querySelector\('aside\.desktop-sidebar \.mini-rail-links'\)/);
const menu=read('src/components/moments/ReelActions.jsx'),songs=read('src/components/moments/ReelSongOptions.jsx');
for(const event of ['pointerdown','focusin','scroll']){
 assert.ok(menu.includes("addEventListener('"+event+"'"));
 assert.ok(menu.includes("removeEventListener('"+event+"'"));
}
assert.match(menu,/\[open\]/);
assert.match(menu,/aria-label="Moment options"/);
for(const label of ['Explore artist','More with this song','Use song'])assert.ok(songs.includes('aria-label="'+label+'"'));
console.log('PASS settled navigation clearance, actual rail selector, scoped scrolling and dismissible accessible Moment options');
