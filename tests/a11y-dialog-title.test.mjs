import assert from 'node:assert/strict';
import fs from 'node:fs';
const moment=fs.readFileSync(new URL('../src/components/moments/MomentComposer.jsx',import.meta.url),'utf8');
assert.match(moment,/stage === 'preview' \? 'Full-screen Moment preview' : 'Edit Moment'/);
assert.match(moment,/<DialogTitle className="sr-only">\{stage === 'library' \? 'Make it a Moment' : 'Review your Moment'\}<\/DialogTitle>/);
const command=fs.readFileSync(new URL('../src/components/ui/command.jsx',import.meta.url),'utf8');
assert.match(command,/<DialogTitle className="sr-only">\{title\}<\/DialogTitle>/);
assert.match(command,/<DialogDescription className="sr-only">\{description\}<\/DialogDescription>/);
console.log('PASS each Moment stage and reusable command dialog are named for assistive technology');
