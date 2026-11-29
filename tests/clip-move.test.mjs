import test from 'node:test';
import assert from 'node:assert/strict';
import {timeLocked,magnetStart,magnetEdges,nudgeAmount,moveReadout,TRACK_CHANGE_SLACK} from '../dist/clip-move.js';

test('changing track holds the time position against sideways drift',()=>{
 assert.equal(timeLocked({px:12,crossing:true}),true,'a few pixels of drift over another track are ignored');
 assert.equal(timeLocked({px:-TRACK_CHANGE_SLACK+1,crossing:true}),true);
 assert.equal(timeLocked({px:TRACK_CHANGE_SLACK,crossing:true}),false,'a real horizontal move is honoured');
 assert.equal(timeLocked({px:5,crossing:true,freed:true}),false,'once freed the clip does not jump back while coming home');
 assert.equal(timeLocked({px:12,crossing:false}),false,'on its own track the clip follows the pointer');
 assert.equal(timeLocked({px:300,crossing:true,shift:true,freed:true}),true,'Shift always holds time');
});
test('Slip catches neighbouring edges with the start or the end of the clip',()=>{
 const track={clips:[{id:'a',start:2,length:1},{id:'me',start:5,length:.5}]},me=track.clips[1],edges=magnetEdges(track,me,[7.25]);
 assert.deepEqual(edges,[0,7.25,2,3]);
 assert.deepEqual(magnetStart(3.02,.5,edges,.05),{start:3,edge:3},'start against the end of the previous clip');
 assert.deepEqual(magnetStart(1.48,.5,edges,.05),{start:1.5,edge:2},'end against the start of the next clip');
 assert.deepEqual(magnetStart(7.27,.5,edges,.05),{start:7.25,edge:7.25},'start on the cursor');
 assert.deepEqual(magnetStart(4,.5,edges,.05),{start:4,edge:null},'nothing near: free placement');
 assert.equal(magnetStart(.02,.5,edges,.05).start,0);
 assert.equal(magnetStart(.3,.5,[.1],.5).start,.1,'never before the session start');
});
test('nudge steps',()=>{
 const stepDuration=.125,bar=2,close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,a+' vs '+b);
 close(nudgeAmount({mode:'slip',stepDuration}),.01/bar);
 close(nudgeAmount({mode:'slip',stepDuration,shift:true}),.1/bar);
 close(nudgeAmount({mode:'slip',stepDuration,alt:true}),.001/bar);
 close(nudgeAmount({mode:'grid',grid:1/16,stepDuration}),1/16);
 close(nudgeAmount({mode:'grid',grid:1/16,stepDuration,shift:true}),1);
 close(nudgeAmount({mode:'grid',grid:1/16,stepDuration,alt:true}),.01/bar);
});
test('readout',()=>{
 assert.equal(moveReadout({position:'003 | 1 | 000',deltaSeconds:.0124}),'003 | 1 | 000 · +12 ms');
 assert.equal(moveReadout({position:'003 | 1 | 000',locked:true,trackName:'VOX 2'}),'→ VOX 2 · 003 | 1 | 000 · temps verrouillé');
 assert.equal(moveReadout({position:'001 | 1 | 000',deltaSeconds:-.5,caught:true}),'001 | 1 | 000 · −500 ms · aimanté');
});
