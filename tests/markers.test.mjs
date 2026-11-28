import test from 'node:test';import assert from 'node:assert/strict';
import {addMarker,removeMarker,markerByNumber,normaliseMarkers,barBeat} from '../dist/markers.js';
test('markers are numbered, sorted, unique per position',()=>{const p={bars:16,tracks:[]};addMarker(p,'a',8);addMarker(p,'b',2.25,'Couplet');assert.deepEqual(p.markers.map(m=>[m.number,m.name,m.bar]),[[2,'Couplet',2.25],[1,'Marqueur 1',8]]);assert.throws(()=>addMarker(p,'c',8),/existe/);
 assert.equal(markerByNumber(p,2).id,'b');removeMarker(p,'a');addMarker(p,'d',4);assert.equal(markerByNumber(p,1).id,'d');assert.equal(barBeat(2.25),'3 | 2');});
test('normalise keeps old projects untouched and repairs numbers',()=>{const p={bars:8,tracks:[]};normaliseMarkers(p);assert.equal('markers' in p,false);p.markers=[{id:'x',bar:20,number:1},{id:'y',bar:1,number:1},{bad:1}];normaliseMarkers(p);assert.deepEqual(p.markers.map(m=>[m.id,m.number,m.bar]),[['y',2,1],['x',1,8]]);});
