import test from 'node:test';import assert from 'node:assert/strict';
import {seededNoise} from '../dist/seeded-noise.js';
test('same seed, same noise; white noise statistics in [-1, 1)',()=>{
 const a=seededNoise(7),b=seededNoise(7),c=seededNoise(8),n=200000;let sum=0,sq=0,same=true,differs=false;
 for(let i=0;i<n;i++){const x=a(),y=b(),z=c();if(x!==y)same=false;if(x!==z)differs=true;assert.ok(x>=-1&&x<1);sum+=x;sq+=x*x;}
 assert.ok(same);assert.ok(differs);assert.ok(Math.abs(sum/n)<.01);assert.ok(Math.abs(sq/n-1/3)<.01,'uniform variance');
});
