import test from 'node:test';
import assert from 'node:assert/strict';
import {ROLL_TYPES,rollVelocities,toggleRoll,stepHasRoll,stepRollHits} from '../dist/drum-rolls.js';
const clip=()=>({pattern:{hat:Array(16).fill(0),clap:Array(16).fill(0)}});
test('each roll type places its hits at the right subdivision, the step keeps the first hit',()=>{
 const cases={r32:[4.5],r32t:[4.333,4.667],r64:[4.25,4.5,4.75],r16t:[4.667,5.333]};
 for(const [type,expected] of Object.entries(cases)){const c=clip();assert.equal(toggleRoll(c,'hat',4,type),true);assert.ok(c.pattern.hat[4]>0);assert.deepEqual(c.hits.map(h=>h.step),expected,type);assert.equal(c.hits.length+1,ROLL_TYPES[type].hits);}
});
test('clicking the same step again removes the roll, leaving no empty hit list',()=>{
 const c=clip();toggleRoll(c,'hat',8,'r64');assert.ok(stepHasRoll(c,'hat',8));assert.equal(toggleRoll(c,'hat',8,'r64'),false);assert.equal(stepHasRoll(c,'hat',8),false);assert.equal(c.hits,undefined);
});
test('a 1/16-triplet roll spans into the next step yet is removed from its own step',()=>{
 const c=clip();toggleRoll(c,'hat',2,'r16t');assert.equal(stepRollHits(c,'hat',2).length,2);assert.equal(stepHasRoll(c,'hat',3),false);toggleRoll(c,'hat',2,'r16t');assert.equal(c.hits,undefined);
});
test('velocity curves: crescendo rises to the step velocity, decrescendo falls from it',()=>{
 assert.deepEqual(rollVelocities(3,.8,'up'),[.44,.62,.8]);assert.deepEqual(rollVelocities(3,.8,'down'),[.8,.62,.44]);assert.deepEqual(rollVelocities(2,.5,'flat'),[.5,.5]);
});
test('rolls on different voices and steps are independent; demo hits without a group are editable by step',()=>{
 const c=clip();toggleRoll(c,'hat',0,'r32');toggleRoll(c,'clap',0,'r32');assert.equal(c.hits.length,2);
 c.hits.push({voice:'hat',step:12.5,velocity:.3},{voice:'hat',step:12.75,velocity:.3});assert.ok(stepHasRoll(c,'hat',12));toggleRoll(c,'hat',12);assert.equal(stepHasRoll(c,'hat',12),false);assert.equal(c.hits.length,2);
});
