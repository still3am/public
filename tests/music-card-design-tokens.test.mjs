import test from 'node:test';import assert from 'node:assert/strict';import postcss from 'postcss';import {readFile} from 'node:fs/promises';
test('catalog card tokens preserve published dimensions and control reveal',async()=>{
 const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');const [css,browse,experience]=await Promise.all(['src/public-song-cards.css','src/components/browse-surfaces.css','src/experience.css'].map(read));
 const root=postcss.parse(css),tokens={};root.walkDecls(/^--pm-song-/,d=>tokens[d.prop]=d.value);
 assert.deepEqual(tokens,{'--pm-song-art-radius':'14px','--pm-song-art-radius-compact':'12px','--pm-song-action-size':'44px','--pm-song-menu-size':'40px','--pm-song-action-inset':'10px','--pm-song-menu-inset':'8px','--pm-song-copy-gap':'9px','--pm-song-row-art-radius':'12px','--pm-song-reveal-duration':'160ms'});
 assert.ok(css.includes('opacity:0;pointer-events:none;transition:opacity var(--pm-song-reveal-duration)'));
 assert.ok(css.includes('@media(any-pointer:coarse)')&&css.includes('data-song-menu-touch=true'));
 assert.ok(css.includes('prefers-reduced-motion:reduce'));
 assert.ok(browse.includes('var(--pm-song-row-art-radius,12px)')&&experience.includes('var(--pm-song-copy-gap,9px)'));
 for(const source of [browse,experience])postcss.parse(source);
});
