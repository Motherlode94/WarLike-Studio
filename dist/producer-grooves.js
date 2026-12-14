// Producer banks: how each bank plays. One two-bar idea per bank — tempo, key, 808 line, motif and drum
// pattern — written for this catalogue; no melody, loop or drum pattern of a named producer is reproduced.
// Phrases only feed auditions and the first clip of an added track; they never change a sound's settings.
import {PRODUCER_BANKS} from './producer-banks.js';
import {toggleRoll} from './drum-rolls.js';

const SCALES={minor:[0,2,3,5,7,8,10],harmonic:[0,2,3,5,7,8,11],phrygian:[0,1,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],major:[0,2,4,5,7,9,11]};
const SCALE_NAMES={minor:'mineur',harmonic:'mineur harmonique',phrygian:'phrygien',dorian:'dorien',major:'majeur'};
const NOTE_NAMES=['Do','Do♯','Ré','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si'];
// root: MIDI note of the 808 tonic. prog: chord root of each bar, in scale degrees from the tonic.
// bass: per bar, [step, length, degree above the bar's chord root]. motif: [step, length, degree from the tonic] over 32 steps.
// drums: two bars of 16 steps per voice — x hit, o soft hit, . rest. rolls: [voice, step, roll type].
const grooves={
 NOIR:{bpm:140,root:31,scale:'minor',prog:[0,-2],bass:[[[0,6],[10,4]],[[0,8],[11,2],[14,2]]],
  motif:[[0,3,4],[6,2,2],[12,4,0],[16,3,5],[22,2,4],[28,4,2]],
  drums:{kick:'x.....x...x.....x......x..x.....',clap:'........x...............x.......',hat:'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.',open:'......................x.........'},rolls:[['hat',14,'r32'],['hat',30,'r64']]},
 GANG:{bpm:150,root:29,scale:'phrygian',prog:[0,1],bass:[[[0,3],[3,3],[8,2],[11,2],[14,2]],[[0,4],[6,2],[8,3],[12,4]]],
  motif:[[0,1,0],[2,1,0],[4,1,1],[6,1,0],[8,1,3],[10,1,0],[12,1,1],[14,1,0],[16,1,0],[18,1,0],[20,1,1],[22,1,0],[24,1,4],[26,1,3],[28,2,1]],
  drums:{kick:'x..x..x...x..x..x..x....x.x...x.',clap:'........x...............x.....x.',hat:'x.o.x.oxx.o.x.o.x.o.x.oxx.o.x.o.',rim:'..........x...............x.....'},rolls:[['hat',6,'r32t'],['hat',22,'r64']]},
 SIDE:{bpm:145,root:30,scale:'minor',prog:[0,0],bass:[[[0,8],[12,3]],[[0,5],[6,2],[10,6]]],
  motif:[[0,3,0],[4,3,2],[8,3,1],[12,3,0],[16,3,4],[20,3,2],[24,3,1],[28,4,-1]],
  drums:{kick:'x.......x..x....x.....x....x....',clap:'........x...............x.......',hat:'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.',perc:'.....x...............x..........'},rolls:[['hat',12,'r32'],['hat',28,'r32t']]},
 PARIS:{bpm:150,root:33,scale:'minor',prog:[0,-2],bass:[[[0,6],[8,4],[14,2]],[[0,6],[8,6]]],
  motif:[[0,2,0],[3,2,2],[6,2,4],[8,2,7],[11,2,4],[14,2,2],[16,2,-2],[19,2,0],[22,2,2],[24,2,5],[27,2,2],[30,2,0]],
  drums:{kick:'x.....x...x.....x.....x..x......',clap:'........x...............x.......',hat:'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.',open:'..............................x.'},rolls:[['hat',10,'r32'],['hat',28,'r32t']]},
 RIOT:{bpm:140,root:28,scale:'harmonic',prog:[0,0],bass:[[[0,4],[6,2],[8,4],[14,2]],[[0,4],[6,2],[8,2],[10,2],[12,4]]],
  motif:[[0,2,0],[3,2,0],[6,2,2],[8,4,1],[16,2,0],[19,2,0],[22,2,4],[24,4,3]],
  drums:{kick:'x.x...x...x.x...x.x...x.x...x...',clap:'........x.....o.........x.......',hat:'xoxoxoxoxoxoxoxoxoxoxoxoxoxoxoxo',tom:'............................x.xx'},rolls:[['hat',7,'r32'],['hat',15,'r32t'],['hat',23,'r64']]},
 CHURCH:{bpm:135,root:34,scale:'minor',prog:[0,3],bass:[[[0,3],[4,2],[8,3],[11,2],[14,2]],[[0,3],[4,2],[8,3],[12,3]]],
  motif:[[0,2,0],[2,2,2],[4,2,4],[6,2,2],[8,2,7],[10,2,4],[12,2,2],[14,2,0],[16,2,3],[18,2,5],[20,2,7],[22,2,5],[24,2,10],[26,2,7],[28,2,5],[30,2,3]],
  drums:{kick:'x.....x.x.......x..x..x.....x...',clap:'........x...............x.......',hat:'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.',open:'....x.......x.......x...........',rim:'..x......x........x......x......'},rolls:[['hat',14,'r32t']]},
 BUBBLE:{bpm:155,root:36,scale:'major',prog:[0,-2],bass:[[[0,10],[12,3]],[[0,6],[8,6]]],
  motif:[[0,2,4],[3,2,7],[6,2,4],[8,3,2],[12,2,4],[16,2,2],[19,2,5],[22,2,2],[24,4,0]],
  drums:{kick:'x......x..x.....x.....x...x..x..',clap:'........x...............x.......',hat:'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.',open:'......................x.........'},rolls:[['hat',4,'r32'],['hat',26,'r32t']]},
 WAVE:{bpm:132,root:35,scale:'minor',prog:[0,-1],bass:[[[0,7],[10,5]],[[0,4],[6,4],[12,4]]],
  motif:[[0,4,2],[4,2,4],[6,4,7],[12,4,4],[16,4,1],[20,2,3],[22,4,6],[28,4,3]],
  drums:{kick:'x.........x.....x......x..x.....',clap:'........x...............x.......',hat:'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.'},rolls:[['hat',6,'r32'],['hat',14,'r32t'],['hat',30,'r64']]},
 ICE:{bpm:148,root:32,scale:'minor',prog:[0,-2],bass:[[[0,4],[6,2],[8,6]],[[0,6],[8,2],[11,2],[14,2]]],
  motif:[[0,2,7],[4,2,4],[8,2,2],[12,2,4],[16,2,5],[20,2,4],[24,2,2],[28,2,0]],
  drums:{kick:'x.....x...x.....x..x......x.....',clap:'........x...............x.......',hat:'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.',open:'....x...........................'},rolls:[['hat',8,'r32'],['hat',22,'r32t']]},
 MEMPHIS:{bpm:160,root:30,scale:'minor',prog:[0,0],bass:[[[0,2],[3,2],[6,2],[10,2],[12,2]],[[0,2],[3,2],[6,2],[8,2],[11,2],[14,2]]],
  motif:[[0,2,0],[4,2,0],[8,2,1],[12,2,0],[16,2,0],[20,2,0],[24,2,-1],[28,2,0]],
  drums:{kick:'x..x..x...x..x..x..x..x..x...x..',clap:'....x.......x.......x.......x...',hat:'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.',perc:'..x..x....x..x....x..x....x..x..'},rolls:[['hat',14,'r32']]},
 STADIUM:{bpm:138,root:31,scale:'minor',prog:[0,-2],bass:[[[0,12]],[[0,6],[8,6]]],
  motif:[[0,4,4],[4,4,7],[8,6,5],[16,4,4],[20,4,2],[24,8,0]],
  drums:{kick:'x.......x.x.....x.....x.....x...',clap:'........x...............x.......',hat:'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.',open:'......x.........................'},rolls:[['hat',12,'r32t'],['hat',28,'r64']]},
 SPACE:{bpm:142,root:29,scale:'phrygian',prog:[0,0],bass:[[[0,6],[8,3],[12,4]],[[0,10],[12,4]]],
  motif:[[0,1,0],[2,1,2],[4,1,4],[6,1,7],[8,1,4],[10,1,2],[12,1,0],[14,1,2],[16,1,1],[18,1,3],[20,1,5],[22,1,8],[24,1,5],[26,1,3],[28,1,1],[30,1,3]],
  drums:{kick:'x.....x....x....x........x.x....',clap:'........x...............x.......',hat:'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.',perc:'.....x.......x.......x.......x..'},rolls:[['hat',2,'r32'],['hat',18,'r32'],['hat',30,'r32t']]},
 SILK:{bpm:128,root:33,scale:'dorian',prog:[0,3],bass:[[[0,6],[8,4],[13,3]],[[0,8],[10,4]]],
  motif:[[0,6,4],[6,2,6],[8,6,7],[16,6,5],[22,2,4],[24,8,2]],
  drums:{kick:'x.....x...x.....x.......x.x.....',clap:'........x...............x.......',hat:'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.',open:'..........x...............x.....',rim:'.......x...............x........'},rolls:[['hat',14,'r32']]},
 EMO:{bpm:160,root:28,scale:'minor',prog:[0,-2],bass:[[[0,8],[10,2],[12,4]],[[0,6],[8,8]]],
  motif:[[0,2,0],[2,2,4],[4,2,7],[6,2,4],[8,2,9],[10,2,7],[12,2,4],[14,2,2],[16,2,-2],[18,2,2],[20,2,5],[22,2,2],[24,2,7],[26,2,5],[28,2,2],[30,2,0]],
  drums:{kick:'x.....x...x.....x.....x..x...x..',clap:'........x...............x.......',hat:'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.',open:'..............................x.'},rolls:[['hat',6,'r32t'],['hat',20,'r32'],['hat',28,'r64']]},
 NOLA:{bpm:96,root:36,scale:'minor',prog:[0,0],bass:[[[0,2],[3,1],[6,2],[8,2],[11,1],[14,2]],[[0,2],[3,1],[6,2],[8,2],[10,2],[14,2]]],
  motif:[[0,1,0],[3,1,2],[6,1,4],[8,1,2],[11,1,0],[14,1,-1],[16,1,0],[19,1,2],[22,1,4],[24,1,5],[27,1,4],[30,1,2]],
  drums:{kick:'x..x..x.x..x..x.x..x..x.x.x...x.',clap:'....x.......x.......x.......x...',hat:'x.oxx.oxx.oxx.oxx.oxx.oxx.oxx.ox',perc:'x.x...x.x.x...x.x.x...x.x.x...x.',tom:'..............................xx'},rolls:[]},
 WEST:{bpm:98,root:31,scale:'minor',prog:[0,0],bass:[[[0,3],[6,2],[10,3]],[[0,3],[6,2],[8,2],[12,3]]],
  motif:[[0,2,0],[4,2,0],[6,2,2],[10,2,0],[16,2,0],[20,2,0],[22,2,3],[26,2,2]],
  drums:{kick:'x.....x...x.....x.....x..x......',clap:'....x.......x.......x.......x...',hat:'..x...x...x...x...x...x...x...x.',shaker:'o.o.o.o.o.o.o.o.o.o.o.o.o.o.o.o.',perc:'......x.......x.......x.......x.'},rolls:[]},
 SLIDE:{bpm:142,root:30,scale:'harmonic',prog:[0,-2],bass:[[[0,4,0],[6,2,7],[8,4,0],[13,3,4]],[[0,6,0],[8,2,7],[10,2,4],[12,4,0]]],
  motif:[[0,3,0],[3,3,2],[6,2,1],[8,4,4],[16,3,0],[19,3,2],[22,2,4],[24,6,5]],
  drums:{kick:'x.....x...x.....x......x..x.....',clap:'........x...................x...',hat:'x..x..x.x..x..x.x..x..x.x..x..x.',rim:'...x......x........x......x.....'},rolls:[['hat',14,'r32t'],['hat',30,'r16t']]},
 COAST:{bpm:92,root:33,scale:'minor',prog:[0,0],bass:[[[0,3],[4,2],[8,3],[11,2],[14,2]],[[0,3],[4,2],[8,2],[10,2],[12,4]]],
  motif:[[0,6,7],[6,2,6],[8,8,4],[16,6,7],[22,2,9],[24,8,7]],
  drums:{kick:'x......x..x.....x......x.xx.....',clap:'....x.......x.......x.......x...',hat:'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.',open:'..............................x.'},rolls:[]},
 STUTTER:{bpm:104,root:34,scale:'phrygian',prog:[0,0],bass:[[[0,2],[3,1],[7,2],[10,1],[11,2]],[[0,2],[3,1],[6,1],[7,2],[12,2],[14,1]]],
  motif:[[0,1,0],[1,1,0],[4,2,1],[8,1,3],[9,1,3],[12,2,1],[16,1,0],[17,1,0],[20,2,1],[24,1,4],[25,1,4],[28,2,3]],
  drums:{kick:'x..x......xx....x..x...x..x..x..',clap:'....x.......x.......x.......x...',hat:'x.ox..x.x.ox..x.x.ox..x.x.ox..x.',rim:'.......x.x.............x.x......',tom:'.............................x.x',perc:'..x......x........x......x......'},rolls:[]},
 SPARSE:{bpm:100,root:35,scale:'dorian',prog:[0,0],bass:[[[0,2],[6,2],[8,1],[10,2]],[[0,2],[6,2],[11,2],[14,2]]],
  motif:[[0,1,0],[3,1,0],[6,1,2],[8,1,4],[11,1,2],[14,1,0],[16,1,0],[19,1,0],[22,1,2],[24,1,5],[27,1,4],[30,1,2]],
  drums:{kick:'x.x.......x.....x.x....x..x.....',clap:'....x.......x.......x.......x...',hat:'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.',rim:'..x....x.....x....x....x.....x..'},rolls:[]}
};
const VOICES=['kick','clap','hat','open','rim','tom','shaker','perc'];
const degree=(scale,d)=>SCALES[scale][((d%7)+7)%7]+12*Math.floor(d/7);
const note=(midi,step,len,velocity)=>({midi,step,len,velocity});

/** Tempo and key of a bank, for display and for the « set tempo » action. */
export function producerGroove(code){
 const g=grooves[code];if(!g)return null;
 return {bpm:g.bpm,root:g.root,scale:g.scale,key:NOTE_NAMES[g.root%12]+' '+SCALE_NAMES[g.scale]};
}
/**
 * Two-bar phrase of one sound. `variant` is the sound's rank among the bank's sounds of the same role, so
 * several sounds of a role loaded together play complementary parts instead of doubling one line.
 */
export function producerPhrase(code,role,variant=0){
 const g=grooves[code];if(!g)return [];
 const at=d=>degree(g.scale,d),v=((variant%4)+4)%4;
 if(role==='bass'){
  const base=g.root;
  // second bass sound: one long note per bar, so an 808 and a sub can be layered without fighting
  if(v%2)return g.prog.map((p,bar)=>note(base+at(p),bar*16,12,.8));
  return g.bass.flatMap((bar,i)=>bar.map(([step,len,d=0])=>note(base+at(g.prog[i]+d),i*16+step,len,step?.75:.9)));
 }
 if(role==='space'){
  const base=g.root+24;
  if(v===1)return [note(base+12+at(4),0,30,.45),note(base+12+at(7),0,30,.4)];
  if(v===2)return g.prog.map((p,bar)=>note(base-12+at(p),bar*16,15,.6));
  if(v===3)return g.prog.flatMap((p,bar)=>[0,2,4].flatMap(d=>[note(base+at(p+d),bar*16,3,.75),note(base+at(p+d),bar*16+10,2,.6)]));
  return g.prog.flatMap((p,bar)=>[0,2,4].map(d=>note(base+at(p+d),bar*16,15,.5)));
 }
 if(role==='drums'){
  // pitched percussion (hand drum, lamella, FM bell): the bank's off-beat figure on two pitches
  const row=g.drums.perc||g.drums.rim||'..x..x....x..x....x..x....x..x..';
  // a second percussion sound answers three steps later, on higher pitches
  if(v%2)return [...row].flatMap((c,step)=>c==='.'?[]:[note(step%8<4?67:72,(step+3)%32,.8,c==='x'?.7:.45)]).sort((a,b)=>a.step-b.step);
  return [...row].flatMap((c,step)=>c==='.'?[]:[note(step%8<4?60:64,step,.8,c==='x'?.8:.5)]);
 }
 const base=g.root+36;
 if(v===1)return g.prog.flatMap((p,bar)=>[[2,0],[6,2],[10,4],[14,2]].map(([step,d])=>note(base-12+at(p+d),bar*16+step,2,.55)));
 if(v===2)return g.motif.filter((_,i)=>i%2===0).map(([step,len,d])=>note(base+12+at(d),step,Math.min(32-step,len*2),.6));
 if(v===3)return g.prog.flatMap((p,bar)=>[0,2,4].flatMap(d=>[note(base+at(p+d),bar*16,2,.7),note(base+at(p+d),bar*16+6,2,.6),note(base+at(p+d),bar*16+12,2,.65)]));
 return g.motif.map(([step,len,d],i)=>note(base+at(d),step,len,i%2?.65:.8));
}
/** Two-bar drum clip content of a bank: a full 32-step pattern for every kit voice, plus hi-hat rolls. */
export function producerDrumClip(code){
 const g=grooves[code];if(!g)return null;
 const clip={pattern:Object.fromEntries(VOICES.map(voice=>[voice,[...(g.drums[voice]||'.'.repeat(32))].map(c=>c==='x'?(voice==='hat'?.75:.9):c==='o'?.45:0)]))};
 for(const [voice,step,type] of g.rolls)toggleRoll(clip,voice,step,type,'up');
 return clip;
}
export const PRODUCER_GROOVE_CODES=Object.freeze(Object.keys(grooves));
if(PRODUCER_BANKS.some(bank=>!grooves[bank.code]))throw Error('Producer bank without a groove');
