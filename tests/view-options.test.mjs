import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {TRACK_HEIGHTS,SCROLL_MODES,validTrackHeight,validScrollMode,stepTrackHeight,followTarget,zoomAnchorScroll,wheelZoom} from '../dist/view-options.js';

test('track heights step through the presets and stop at both ends',()=>{
 assert.deepEqual(TRACK_HEIGHTS.map(x=>x[0]),['micro','small','medium','default','jumbo']);
 assert.equal(stepTrackHeight('default',-1),'medium');assert.equal(stepTrackHeight('default',1),'jumbo');
 assert.equal(stepTrackHeight('micro',-1),'micro');assert.equal(stepTrackHeight('jumbo',1),'jumbo');
 assert.equal(validTrackHeight('huge'),'default');assert.equal(stepTrackHeight('huge',-1),'medium');
});
test('scroll mode defaults to Page, as Pro Tools does',()=>{
 assert.deepEqual(SCROLL_MODES.map(x=>x[0]),['none','page','continuous']);
 assert.equal(validScrollMode(null),'page');assert.equal(validScrollMode('none'),'none');
});
const view={scrollLeft:1000,clientWidth:1400,label:270,scrollWidth:9000};
test('Page: the view stays still while the playhead is visible',()=>{
 assert.equal(followTarget({...view,mode:'page',x:1270}),null);
 assert.equal(followTarget({...view,mode:'page',x:2400}),null);
});
test('Page: the playhead leaving on the right turns the page and lands at the left edge',()=>{
 assert.equal(followTarget({...view,mode:'page',x:2401}),2131);
});
test('Page: a playhead behind the track column (loop back, rewind) is brought back',()=>{
 assert.equal(followTarget({...view,mode:'page',x:1100}),830);
 assert.equal(followTarget({...view,mode:'page',x:270}),0);
});
test('Continuous keeps the playhead centred and clamps at both ends of the session',()=>{
 assert.equal(followTarget({...view,mode:'continuous',x:3000}),3000-270-565);
 assert.equal(followTarget({...view,mode:'continuous',x:300,scrollLeft:40}),0);
 assert.equal(followTarget({...view,mode:'continuous',x:8990}),7600);
 assert.equal(followTarget({...view,mode:'continuous',x:1835}),null);
});
test('None never moves, nor does a view too narrow to show the timeline',()=>{
 assert.equal(followTarget({...view,mode:'none',x:5000}),null);
 assert.equal(followTarget({...view,mode:'page',x:5000,clientWidth:300}),null);
 assert.equal(followTarget({...view,mode:'page',x:NaN}),null);
});
test('zoom keeps the time under the pointer in place',()=>{
 // Pointer 700 px from the left of the scroller, label 270: time fraction (500+700-270)/2000.
 const before={pointer:700,scrollLeft:500,label:270,oldWidth:2000,newWidth:4000};
 const after=zoomAnchorScroll(before);
 assert.equal((after+700-270)/4000,(500+700-270)/2000);
 assert.equal(zoomAnchorScroll({...before,newWidth:2000}),500);
 assert.equal(zoomAnchorScroll({pointer:700,scrollLeft:0,label:270,oldWidth:2000,newWidth:1000}),0,'never scrolls before the start');
 assert.equal(zoomAnchorScroll({pointer:100,scrollLeft:0,label:270,oldWidth:2000,newWidth:4000}),0,'a pointer over the track column anchors on the timeline start');
});
test('wheel zoom: up zooms in, down zooms out, inside the session limits',()=>{
 assert.ok(wheelZoom(1,-100)>1);assert.ok(wheelZoom(1,100)<1);
 assert.equal(wheelZoom(.5,5000),.5);assert.equal(wheelZoom(128,-5000),128);
 assert.ok(Math.abs(wheelZoom(wheelZoom(2,-120),120)-2)<.02,'a notch in then out returns to the same zoom');
});
test('the app wires follow, anchored zoom, Ctrl+M and the height shortcut',async()=>{
 const app=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');
 assert.match(app,/viewOptions\?\.follow\(offset\)/);
 assert.match(app,/function toggleClipMute\(\)/);
 assert.match(app,/A\('clip-mute'/);
 assert.match(app,/viewOptions\?\.stepHeight/);
 const audio=await readFile(new URL('../dist/audio.js',import.meta.url),'utf8');
 assert.ok(audio.split('clip.muted').length>=6,'playback and export skip muted clips');
});
