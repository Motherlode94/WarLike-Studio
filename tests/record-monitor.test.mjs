import test from 'node:test';
import assert from 'node:assert/strict';
import {inputLevel,spectrumBars,meterPosition,formatDb,safeMonitorDb} from '../dist/record-monitor.js';

test('input level',()=>{
 const sine=Float32Array.from({length:4800},(_,i)=>Math.sin(2*Math.PI*i/48)*.5),level=inputLevel(sine);
 assert.ok(Math.abs(level.peakDb+6.02)<.1);assert.ok(Math.abs(level.rmsDb+9.03)<.1);assert.equal(level.clipped,false);
 assert.equal(inputLevel(new Float32Array(100)).peakDb,-Infinity);assert.equal(inputLevel(Float32Array.of(1,-1)).clipped,true);
});
test('spectrum bars follow the frequency of the sound',()=>{
 const bins=1024,rate=48000,data=new Float32Array(bins).fill(-100);data[Math.round(1000/(rate/2/bins))]=-20;
 const bars=spectrumBars(data,rate,48),top=bars.indexOf(Math.max(...bars));
 assert.equal(bars.length,48);assert.ok(Math.abs(bars[top]-.875)<.01,'-20 dB on a -90..-10 scale');
 const expected=Math.floor(48*Math.log(1000/40)/Math.log(16000/40));assert.ok(Math.abs(top-expected)<=1,'1 kHz lands at bar '+top+', expected '+expected);
 assert.ok(bars.filter(v=>v>0).length<=2,'the other bars stay empty');
 const low=new Float32Array(bins).fill(-100);low[2]=-30;assert.ok(spectrumBars(low,rate,48).indexOf(Math.max(...spectrumBars(low,rate,48)))<4,'a 47 Hz tone sits at the left');
});
test('meter and safe return level',()=>{
 assert.equal(meterPosition(-60),0);assert.equal(meterPosition(0),1);assert.equal(meterPosition(-30),.5);assert.equal(meterPosition(-Infinity),0);assert.equal(meterPosition(6),1);
 assert.equal(formatDb(-12.34),'−12,3 dB');assert.equal(formatDb(-Infinity),'−∞ dB');assert.equal(formatDb(-80),'−∞ dB');
 assert.equal(safeMonitorDb(0),-6,'never louder than -6 dB');assert.equal(safeMonitorDb(-90),-36);assert.equal(safeMonitorDb('x'),-18);assert.equal(safeMonitorDb(-12),-12);
});
