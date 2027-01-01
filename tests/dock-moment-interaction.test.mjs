import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=path=>fs.readFileSync(path,'utf8');
const css=read('src/components/rail-dock.css'),dock=read('src/components/useRailDock.js'),sidebar=read('src/components/Sidebar.jsx');
// The navigation changes its own orientation, never page geometry.
const layoutRules=[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
 .filter(([,selector])=>selector.includes('>.desktop-workspace>.app-content'));
const geometry=layoutRules.filter(([,selector,declarations])=>/padding-(?:left|right|inline|top)\s*:|--app-gutter\s*:/.test(declarations));
assert.equal(geometry.length,2);
for(const [,selector] of geometry){
 assert.match(selector,/\[data-docked\]/);
 assert.doesNotMatch(selector,/data-docked=(?:left|right|top|bottom)/);
}
assert.match(geometry[0][2],/--app-gutter:clamp\(76px,6vw,84px\)/);
assert.match(geometry[0][2],/padding-inline:var\(--app-gutter\)/);
assert.doesNotMatch(css,/data-docked=(?:left|right|top|bottom)[^\n]*app-content[^\n]*\{\s*(?:--app-gutter|padding-(?:left|right|inline|top)):/);
assert.match(css,/scroll-padding-left:84px/);
assert.match(css,/scroll-padding-right:84px/);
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
console.log('PASS position-independent navigation clearance, actual rail selector, scoped scrolling and dismissible accessible Moment options');
