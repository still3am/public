import fs from 'node:fs';
import assert from 'node:assert/strict';
const reel=fs.readFileSync('src/components/moments/mobile-feed.css','utf8');
const nav=fs.readFileSync('src/components/music-surface.css','utf8');
const base=fs.readFileSync('src/index.css','utf8');
assert.doesNotMatch(reel,/\.reels-tabs[^{]*\[aria-pressed=true\][^{]*::after/);
assert.match(reel,/\.reels-tabs > button\[aria-pressed=true\] \{[^}]*background:#ffffff1a/);
assert.match(reel,/\.reels-tabs[^{]*:focus-visible/,'keyboard focus remains visible');
assert.doesNotMatch(nav,/\.library-navigation[^{]*\[aria-pressed="true"\][^{]*\{[^}]*underline/);
assert.doesNotMatch(nav,/\.mobile-nav-tab\.is-active\s*\{[^}]*inset\s+0\s+-/);
assert.doesNotMatch(base,/\.library-navigation button(?:\.active)?\{[^}]*border-(?:bottom|color)/);
// The visible handle was removed on request; its invisible tap target stays.
assert.doesNotMatch(reel,/\.reels-reveal-chrome span/,'the removed reveal handle stays gone');
assert.match(reel,/\.public-reels \.reels-reveal-chrome\{/,'the invisible reveal tap target is kept');
console.log('PASS navigation no longer uses selection underlines; focus and the reveal tap target are preserved');