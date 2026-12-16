import assert from 'node:assert/strict';
import {claimRecommendLessExplanation} from '../src/lib/recommendLessEducation.js';
const saved=new Map();globalThis.localStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
assert.equal(claimRecommendLessExplanation('one'),true);assert.equal(claimRecommendLessExplanation('one'),false);
assert.equal(claimRecommendLessExplanation('two',true),false);assert.equal(claimRecommendLessExplanation('three'),true);
saved.set('public:recommend-less-explained:restored','true');assert.equal(claimRecommendLessExplanation('restored'),false);
globalThis.localStorage={getItem(){throw Error('Unavailable');},setItem(){throw Error('Unavailable');}};
assert.equal(claimRecommendLessExplanation('fallback'),true);assert.equal(claimRecommendLessExplanation('fallback'),false);
console.log('PASS explanation appears once per account, respects saved completion and handles unavailable storage');
