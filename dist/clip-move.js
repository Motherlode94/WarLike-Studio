// Moving clips precisely. Pure helpers used by the Edit window drag and by Nudge.
//
// Changing track without changing time: a hand that drags a clip up or down always drifts a few pixels sideways.
// While the clip is over another track, that drift is ignored until it clearly becomes a horizontal move;
// Shift keeps the time position whatever the drift (Pro Tools: constrained vertical drag).
export const TRACK_CHANGE_SLACK=28,MAGNET_PIXELS=8;
export function timeLocked({px=0,crossing=false,shift=false,freed=false}={}){
 if(shift)return true;
 return crossing&&!freed&&Math.abs(px)<TRACK_CHANGE_SLACK;
}
// Slip has no grid, so the clip catches the edges that matter instead: neighbouring clips, the cursor, the session start.
// Returns the start to use and the edge caught, if any.
export function magnetStart(start,length,edges,tolerance){
 let best=null;
 for(const edge of edges){
  if(!Number.isFinite(edge))continue;
  for(const candidate of [edge,edge-length]){
   const distance=Math.abs(candidate-start);
   if(candidate>=-1e-9&&distance<=tolerance&&(!best||distance<best.distance))best={start:Math.max(0,candidate),edge,distance};
  }
 }
 return best?{start:best.start,edge:best.edge}:{start,edge:null};
}
export function magnetEdges(track,clip,extra=[]){
 const edges=[0,...extra];
 for(const other of track?.clips||[])if(other.id!==clip.id)edges.push(other.start,other.start+other.length);
 return edges;
}
// Nudge step in bars. Slip: 10 ms, Shift 100 ms, Alt 1 ms. Grid: one grid step, Shift one bar, Alt 10 ms off the grid.
export function nudgeAmount({mode='grid',grid=1/16,stepDuration=.125,shift=false,alt=false}={}){
 const bar=stepDuration*16,ms=n=>n/1000/bar;
 if(mode==='slip')return alt?ms(1):shift?ms(100):ms(10);
 return alt?ms(10):shift?1:grid;
}
const signedMs=seconds=>{const ms=Math.round(seconds*1000);return (ms>0?'+':ms<0?'−':'±')+Math.abs(ms)+' ms';};
// Text shown on the clip while it moves: where it lands, how far it travelled, and whether time is held.
export function moveReadout({position,deltaSeconds=0,locked=false,trackName='',caught=false}={}){
 return [trackName?'→ '+trackName:'',position,locked?'temps verrouillé':signedMs(deltaSeconds),caught?'aimanté':''].filter(Boolean).join(' · ');
}
