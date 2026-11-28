// Per-step drum rolls (MPC / Maschine 'note repeat' practice, trap rolls as described by MusicRadar /
// Computer Music and Native Instruments): a roll is a group of fine hits (clip.hits) starting on a grid step.
// The grid step keeps the first hit; the following hits are stored as fractional steps.
export const ROLL_TYPES=Object.freeze({
 r32:{label:'1/32',hits:2,spacing:1/2},
 r32t:{label:'1/32 triolet',hits:3,spacing:1/3},
 r64:{label:'1/64',hits:4,spacing:1/4},
 r16t:{label:'1/16 triolet',hits:3,spacing:2/3}
});
export const ROLL_CURVES=Object.freeze({up:'Crescendo',down:'Decrescendo',flat:'Plat'});
const round=v=>Math.round(v*1000)/1000;

/** Velocities of a roll from the base velocity: crescendo rises to it, decrescendo falls from it. */
export function rollVelocities(count,base,curve='up'){
 const b=Math.max(.05,Math.min(1,Number(base)||.8));
 return Array.from({length:count},(_,i)=>{const t=count>1?i/(count-1):1;const f=curve==='flat'?1:curve==='down'?1-.45*t:.55+.45*t;return Math.round(b*f*100)/100;});
}
/** Fine hits of a voice whose roll group starts on this step, or (older/demo hits) that fall inside it. */
export function stepRollHits(clip,voice,step){
 return (clip?.hits||[]).filter(h=>h.voice===voice&&(h.group===step||h.group===undefined&&h.step>=step&&h.step<step+1));
}
export function stepHasRoll(clip,voice,step){return stepRollHits(clip,voice,step).length>0;}

/** Add a roll on a step (the step turns on with the first hit), or remove the roll already there. */
export function toggleRoll(clip,voice,step,type='r32',curve='up'){
 const spec=ROLL_TYPES[type];if(!clip?.pattern?.[voice]||!spec)return false;
 const existing=stepRollHits(clip,voice,step);
 if(existing.length){clip.hits=clip.hits.filter(h=>!existing.includes(h));if(!clip.hits.length)delete clip.hits;return false;}
 const row=clip.pattern[voice],velocities=rollVelocities(spec.hits,row[step]||.8,curve);
 row[step]=velocities[0];
 const hits=velocities.slice(1).map((velocity,i)=>({voice,step:round(step+(i+1)*spec.spacing),velocity,group:step}));
 // A grid hit under a roll hit would flam: the roll replaces it.
 for(const h of hits){const i=Math.round(h.step);if(i!==step&&i<row.length&&Math.abs(i-h.step)<.25)row[i]=0;}
 clip.hits=[...(clip.hits||[]),...hits];
 return true;
}
