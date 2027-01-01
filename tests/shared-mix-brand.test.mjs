import assert from 'node:assert/strict';
import fs from 'node:fs';
const src=fs.readFileSync('src/components/home/MadeForYou.jsx','utf8');
const shared=src.slice(src.indexOf('if (!isRecap) return ('),src.indexOf('return <div className="release-page personal-mix-page'));
assert.ok(shared.includes('<MotionGradient colors={mix.palette}'));
assert.ok(shared.includes('<div className="pl-genre-brand" aria-hidden="true"><Logo width="160px" className="personal-mix-logo" /></div>'));
assert.doesNotMatch(shared,/mix\.kind\s*===\s*['"]genre['"]\s*&&\s*<div className="pl-genre-brand"/);
assert.equal((shared.match(/className="pl-genre-brand"/g)||[]).length,1);
console.log('Shared Home and genre release artwork uses one centered PUBLIC wordmark.');
