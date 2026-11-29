// FORGE CLEAN measured on a synthetic voice (syllables, pauses, a 4,5 s held note) in stationary noise.
import test from 'node:test';
import assert from 'node:assert/strict';
const rate=48000;globalThis.sampleRate=rate;const registry={};
globalThis.AudioWorkletProcessor=class{constructor(){this.port={postMessage(){},close(){},onmessage:null};}};globalThis.registerProcessor=(name,c)=>registry[name]=c;
await import('../dist/forge-worklet.js');
const Clean=registry['forge-clean'],seconds=11,db=x=>10*Math.log10(x+1e-20);
const voice=new Float32Array(rate*seconds);for(let i=0;i<voice.length;i++){const t=i/rate;let env=0;if(t<4)env=Math.max(0,Math.sin(2*Math.PI*1.5*t))**.5;else if(t>=5.5&&t<10)env=Math.min(1,(t-5.5)*20)*Math.min(1,(10-t)*10);const f=180*(1+.01*Math.sin(2*Math.PI*5*t));let v=0;for(let h=1;h<=24;h++)v+=Math.sin(2*Math.PI*f*h*t)/h**1.3;voice[i]=v*env*.12;}
const power=(x,a,b)=>{let s=0;for(let i=Math.round(a*rate);i<Math.round(b*rate);i++)s+=x[i]*x[i];return s/((b-a)*rate);};
const noise=(()=>{const x=new Float32Array(voice.length);let s=9,y=0;for(let i=0;i<x.length;i++){s=(s*16807)%2147483647;const w=s/1073741823-1;y=.85*y+.15*w;x[i]=w*.4+y*1.6;}const scale=Math.sqrt(power(voice,5.6,9.9)/power(x,0,seconds)/100);return x.map(v=>v*scale);})(); // 20 dB under the held note
const run=(input,reduction=18)=>{const p=new Clean(),out=new Float32Array(input.length),P={reduction:[reduction],sensitivity:[3],smooth:[.5],learn:[0]};for(let i=0;i+128<=input.length;i+=128){const o=[new Float32Array(128)];p.process([[input.subarray(i,i+128)]],[o],P);out.set(o[0],i);}return out.subarray(1024);};// 1024 samples of latency
const snr=(y,a,b)=>{let e=0,s=0;for(let i=Math.round(a*rate);i<Math.round(b*rate);i++){e+=(y[i]-voice[i])**2;s+=voice[i]**2;}return db(s/e);};
const mixed=voice.map((v,i)=>v+noise[i]);

test('silences reach the full reduction, without chirping residue',()=>{
 const y=run(mixed),reduction=db(power(mixed,4.4,5.3))-db(power(y,4.4,5.3));
 assert.ok(Math.abs(reduction-18)<1,'reduction in the pause: '+reduction.toFixed(1)+' dB');
 const frames=[];for(let t=4.4;t<5.3;t+=.01)frames.push(db(power(y,t,t+.01)));const mean=frames.reduce((a,b)=>a+b)/frames.length,flutter=Math.sqrt(frames.reduce((a,b)=>a+(b-mean)**2,0)/frames.length);
 assert.ok(flutter<1,'the residue is steady: '+flutter.toFixed(2)+' dB of fluctuation');
});
test('a held note is not eaten',()=>{
 const y=run(mixed);
 assert.ok(snr(y,5.8,9.8)>18,'held note after processing: '+snr(y,5.8,9.8).toFixed(1)+' dB to the clean voice (20 dB before, 10,5 dB with the previous algorithm)');
 const end=db(power(y,9,9.8))-db(power(voice,9,9.8));assert.ok(end>-1,'level of the note after 4 s: '+end.toFixed(2)+' dB');
 assert.ok(snr(y,.2,3.8)>17,'syllables: '+snr(y,.2,3.8).toFixed(1)+' dB');
});
test('a clean voice passes almost untouched',()=>{
 const y=run(voice),loss=db(power(y,5.8,9.8))-db(power(voice,5.8,9.8));assert.ok(Math.abs(loss)<.3,loss.toFixed(2)+' dB');
});
test('digital silence before the take does not switch the reduction off',()=>{
 const gapped=Float32Array.from(mixed);gapped.fill(0,0,Math.round(1.2*rate));const y=run(gapped),reduction=db(power(gapped,4.4,5.3))-db(power(y,4.4,5.3));
 assert.ok(reduction>16,'reduction 3 s after a silent start: '+reduction.toFixed(1)+' dB (0 dB with the previous algorithm)');
});
