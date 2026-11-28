// Three original arrangements. Each score owns its harmony, rhythm and orchestration.
const uid=()=>Math.random().toString(36).slice(2,11);
export const FACTORY_STYLES={
 nocturne:{key:6,scale:'minor',keyName:'Fa♯ mineur',harmony:'F♯m(add9) · Dmaj7 · Amaj7 · E(add9)',palette:'808, cloches EXO, piano feutré et nappe sombre',
  tracks:[['drums','TRAP · HALF-TIME',0,-7,{}],['bass','808 · FONDATION',1,-12,{release:.14}],['exo','EXO · NIGHT BELLS',21,-7,{space:.1,output:-5,release:.65,motion:0}],['piano','GRAND · ACCORDS SOMBRES',1,-15,{release:.55}],['pad','HALO · OMBRES',0,-24,{attack:.7,release:1.2}],['pluck','STRING · RÉPONSE',0,-22,{decay:.16,brightness:3400}]],
  chords:[[54,57,61,68],[50,54,57,61],[57,61,64,68],[52,56,59,66]],roots:[30,26,33,28]},
 soleil:{key:2,scale:'major',keyName:'Ré majeur',harmony:'Dmaj7 · Bm7 · Gmaj7 · A',palette:'Strumstick, marimba, kalimba, flûte et basse synthétique courte',
  tracks:[['drums','AFRO · PERCUSSIONS',3,-8,{decay:.16,hat:.56}],['exo','EXO · BASSE SYNCOPÉE',16,-5,{transposeA:0,transposeB:0,waveA:0,waveB:1,blend:.12,attack:.008,decay:.24,sustain:.48,release:.07,cutoff:1100,output:0}],['strum','STRUM · CONTRETEMPS',0,-14,{release:.12,brightness:9000}],['marimba','MARIMBA · MOTIF',0,-13,{release:.18}],['kalimba','KALIMBA · RÉPONSE',2,-18,{release:.24}],['flute','FLÛTE · REFRAIN',0,-18,{release:.13}]],
  chords:[[62,66,69,73],[59,62,66,69],[55,59,62,66],[57,61,64,69]],roots:[38,35,31,33]},
 brume:{key:0,scale:'minor',keyName:'Do mineur',harmony:'Cm9 · A♭maj9 · Fm9 · B♭13',palette:'Clavier FM enregistré, piano, vibraphone et basse ronde',
  tracks:[['drums','R&B · POCKET',1,-9,{decay:.18,hat:.38}],['exo','EXO · SOUL BASS',16,-7,{transposeA:0,transposeB:0,blend:.08,attack:.014,decay:.5,sustain:.65,release:.13,output:0}],['epiano','FM KEYS · NEO SOUL',1,-13,{brightness:6200,release:.55}],['piano','GRAND · FILIGRANE',1,-19,{release:.65}],['pad','HALO · AIR',1,-28,{attack:.9,release:1.5}],['vibes','VIBES · RÉPONSE',0,-21,{release:.8}]],
  chords:[[48,55,58,62,63],[44,51,55,60,63],[41,48,51,55,56],[46,53,56,60,62]],roots:[24,32,29,34]}
};
const n=(step,midi,len=1,velocity=.75)=>({id:uid(),step,midi,len,velocity});
function drumScore(style,section){
 const rows=Object.fromEntries(['kick','clap','hat','open','rim','tom','shaker','perc'].map(v=>[v,Array(64).fill(0)]));
 const hit=(voice,step,velocity=1)=>{if(step>=0&&step<64)rows[voice][step]=velocity;};
 for(let bar=0;bar<4;bar++){
  const b=bar*16,intro=section===0,hook=section===3;
  if(style==='nocturne'){
   // Half-time Atlanta trap after Metro Boomin / Southside practice: kick locked to the 808, snare+clap on
   // beat 3, hi-hats that change resolution inside the phrase (see trapHatHits for the finer notes).
   for(const s of (intro?[0]:bar%2?[0,5,10,14]:[0,6,11]))hit('kick',b+s,s===0?.95:.76);
   if(!intro||bar>=2)hit('clap',b+8,.86);
   if(intro){for(const s of [2,10])hit('hat',b+s,.26);continue;}
   // Grid part of the hats: accented 8ths on beats, softer off-beats; bar 3 leaves beat 4 to the roll.
   const grid=bar===0?[0,2,4,6,8,10]:bar===1?[0,2,4,5,6,7,8,10,12]:bar===2?[0,2,4,6]:[0,1,2,3,4,6,10];
   for(const s of grid)hit('hat',b+s,s%4===0?.46:s%2?.2:.3);
   if(bar%2)hit('open',b+14-(hook?0:8),.28);
   // Ghost snare before the next bar (the 'pickup' heard on Southside / Wheezy drums).
   if(bar===1||bar===3&&section===1)hit('rim',b+15,.24);
  }else if(style==='soleil'){
   for(const s of (intro?[0,10]:hook?(bar%2?[0,3,6,10,14]:[0,6,8,11,14]):bar%2?[0,3,8,11]:[0,6,10]))hit('kick',b+s,s===0?.84:.64);
   for(const s of [3,7,11,14])hit('rim',b+s,s===7?.56:.38);
   for(let s=0;s<16;s++)hit('shaker',b+s,s%4===3?.34:s%2?.22:.13);
   if(!intro){for(const s of [4,12])hit('clap',b+s,.42);for(const s of [2,6,10,14])hit('hat',b+s,.3);}
   for(const s of [2,5,9,15])hit('perc',b+s,s===9?.5:.32);
   if(hook||bar===3)for(const s of [7,13,15])hit('tom',b+s,.36+(s%3)*.08);
   if(hook)hit('open',b+14,.26);
  }else{
   for(const s of (intro?[0]:hook?(bar%2?[0,3,8,11]:[0,7,10,14]):bar%2?[0,7,11]:[0,6,10]))hit('kick',b+s,s===0?.7:.47);
   if(!intro||bar>=2)for(const s of [4,12])hit('clap',b+s,.48);
   for(const s of (intro?[2,10]:[0,2,4,6,8,10,12,14]))hit('hat',b+s,s%4===0?.26:.14);
   if(!intro){hit('rim',b+11,.18);if(bar%2)hit('open',b+15,.16);}
   if(hook&&bar===3){hit('tom',b+14,.26);hit('perc',b+15,.2);}
  }
 }
 return rows;
}

// Finer trap hats and fills (fractional steps), after the references used for Nocturne:
// - mixed resolution inside a bar: 8ths, 16th triplets (2/3 step), 8th triplets (4/3 step), 32nd rolls (1/2 step)
//   (MusicRadar / Computer Music 'mixed-resolution trap hi-hats'; Native Instruments 'How to make a trap beat');
// - the first note of a fast group pushed a 32nd ahead of the beat;
// - velocity ramps through rolls instead of flat values; a snare roll only into the next section.

/** Remove grid hits of the same voice that sit under a fine hit (avoids accidental flams). */
export function clearGridUnderHits(pattern,hits,window=.6){
 for(const h of hits){const row=pattern?.[h.voice];if(!row)continue;for(let i=Math.ceil(h.step-window);i<=Math.floor(h.step+window);i++)if(i>=0&&i<row.length)row[i]=0;}
 return pattern;
}
export function trapHatHits(section){
 if(section===0)return [];
 const hits=[],add=(voice,step,velocity)=>hits.push({voice,step:Math.round(step*1000)/1000,velocity:Math.round(velocity*100)/100});
 const ramp=(voice,from,count,spacing,v0,v1)=>{for(let i=0;i<count;i++)add(voice,from+i*spacing,v0+(v1-v0)*(count>1?i/(count-1):0));};
 // Bar 1: beat 4 in 16th triplets, pushed a 32nd early, rising.
 ramp('hat',11.5,6,2/3,.22,.4);
 // Bar 2: 32nd roll on the last 8th.
 ramp('hat',16+14,4,.5,.2,.38);
 // Bar 3: switch to 8th triplets over beats 3-4 (the 'slow-down' feel).
 ramp('hat',32+8,6,4/3,.34,.26);
 // Bar 4: 16ths, then 16th triplets on beat 3 (pushed a 32nd), then a 32nd roll into the next bar.
 ramp('hat',48+7.5,3,2/3,.26,.36);
 ramp('hat',48+12,8,.5,.18,.44);
 // Into the next section: snare roll (32nds), rising, on the refrain and the second verse only.
 if(section===2||section===3)ramp('rim',48+14,4,.5,.18,.42);
 return hits;
}
function melodicScore(style,role,section){
 const spec=FACTORY_STYLES[style],notes=[],intro=section===0,hook=section===3;
 const add=(step,pitch,len,vel)=>notes.push(n(Math.max(0,step),pitch,Math.min(len,64-step),vel));
 const chord=(step,pitches,len,vel,spread=0)=>pitches.forEach((pitch,i)=>add(step+i*spread,pitch,len-i*spread,vel-i*.022));
 for(let bar=0;bar<4;bar++){
  const b=bar*16,ch=spec.chords[bar],root=spec.roots[bar];
  if(style==='nocturne'){
   if(role===1){if(intro&&bar<2)continue;
    // 808 slides (Southside / 808 Mafia practice): one glide per two bars, on a held note, toward the next root.
    // Bar 2 of the pair falls an octave on its last note; the refrain adds a fifth-up glide mid-bar.
    for(const [s,offset,len,v,slide] of (bar%2?[[0,0,4,.9],[5,0,3,.7],[10,12,1,.7],[12,0,3,.86,hook?7:0],[15,7,.6,.63]]:[[0,0,5,.94],[6,0,3,.73],[11,7,2,.8],[14,12,1.5,.73,section>=1?-12:0]])){const at=notes.length;add(b+s,root+offset,len,v);if(slide)notes[at].slide=slide;}}
   if(role===2){const motif=bar%2?[ch[3]+12,ch[1]+12,ch[0]+12,ch[2]+12]:[ch[2]+24,ch[2]+12,ch[1]+12,ch[0]+12];for(let i=0;i<(intro?2:4);i++)add(b+[0,3,7,12][i],motif[i],hook?2:1.6,.57+i%2*.12);if(hook)add(b+14,root+60,1,.5);}
   if(role===3)chord(b+.08,ch,hook?12:7,intro?.45:.58,.025);
   if(role===4)chord(b,ch.map(p=>p-12),15,.42);
   if(role===5&&!intro&&bar%2)for(const [i,s] of [9,12,15].entries())add(b+s,[ch[2]+12,ch[1]+12,ch[0]+12][i],.8,.45);
  }else if(style==='soleil'){
   if(role===1){for(const [s,offset,len,v] of (intro?[[0,0,3.4,.82],[10,7,2,.65]]:hook?[[0,0,2,.86],[3,0,1,.65],[6,7,1.4,.72],[8,12,1.4,.74],[11,0,2,.8],[14,7,1,.64]]:bar%2?[[0,0,2.7,.84],[3,7,1,.63],[8,0,2,.78],[11,0,2.6,.73],[15,12,.7,.58]]:[[0,0,2.7,.84],[3,7,1,.63],[6,0,1.8,.72],[10,0,2.6,.8],[14,12,1,.64]]))add(b+s,root+offset,len,v);}
   if(role===2)for(const [i,s] of (intro?[2,10]:hook?[2,5,8,11,14]:bar%2?[3,7,11,14]:[2,6,9,13]).entries())chord(b+s,ch.slice(0,3),.85,.57+i%2*.1,.06);
   if(role===3){const pitches=[ch[0]+12,ch[2]+12,ch[1]+12,ch[2]+12,ch[0]+12];for(const [i,s] of [0,3,6,10,14].entries())add(b+s,pitches[(i+bar%2)%5],1,.65-i%2*.12);}
   if(role===4&&!intro)for(const [i,s] of [1,7,12,15].entries())add(b+s,[ch[2]+12,ch[1]+12,ch[0]+12,ch[1]+12][i],.8,.48+i%2*.12);
   if(role===5&&(hook||section===2)){for(const [i,s] of [1,4,7,10].entries())add(b+s,[ch[2]+12,ch[1]+12,ch[0]+12,ch[2]+12][(i+bar)%4],i===3?3:1.6,.63-i*.035);}
  }else{
   if(role===1){for(const [s,pitch,len,v] of (hook?[[0,root,3,.82],[3.1,root,2,.65],[8,root+7,2.6,.72],[11.1,root+12,3,.68]]:[[0,root,5.5,.78],[7.1,root+7,2.4,.62],[10.1,root+12,3.4,.69]]))add(b+s,pitch,len,v);}
   if(role===2){chord(b+.16,ch,intro?11:5.5,.59,.09);if(!intro)chord(b+(hook?7.2:9.2),[...ch.slice(1),ch[0]+12],hook?3.6:4.8,.47,.075);}
   if(role===3&&(!intro||bar===3)){for(const [i,s] of [5.15,7.1,13.15].entries())add(b+s,[ch[4]+12,ch[3]+12,ch[2]+12][i],1.8,.4+i*.04);}
   if(role===4)chord(b,ch.slice(1,4),15,.33);
   if(role===5&&(hook||section===2))for(const [i,s] of [2.12,6.15,11.12].entries())add(b+s,[ch[4]+12,ch[2]+12,ch[3]+12][i],2,.43-i*.03);
  }
 }
 return notes;
}
export function createFactoryArrangement(template,makeTrack){
 const style=template.id,spec=FACTORY_STYLES[style];if(!spec)throw Error('Arrangement inconnu.');
 const sections=['INTRO','COUPLET A','COUPLET B','REFRAIN'].map((name,i)=>({name,start:i*4,length:4}));
 const tracks=spec.tracks.map(([type,name,preset,volume,params],role)=>{
  const track=makeTrack(type,preset);Object.assign(track,{name,volume,pan:role===4?-.2:role===5?.22:0,instrument:{...track.instrument,...params}});
  // Prepared effects belong to the demonstration only; no blanket five-effect chain.
  const fx=role>=2?(type==='pad'?{aura:{mix:.14}}:role===5?{echo:{mix:.08,feedback:.24}}:{}):{};
  track.inserts=Array(12).fill(null);Object.entries(fx).forEach(([id,settings],i)=>{track.inserts[i]=id;Object.assign(track.effects[id],settings,{enabled:true});});
  for(const [section,part] of sections.entries()){
   if(role===5&&section<2)continue;
   const clip={id:uid(),name:part.name+' / '+name,start:part.start,length:part.length,patternSteps:64};
   if(type==='drums'){clip.pattern=drumScore(style,section);if(style==='nocturne'){const hits=trapHatHits(section);if(hits.length){clip.hits=hits;clearGridUnderHits(clip.pattern,hits);}}}else clip.notes=melodicScore(style,role,section);
   if(type==='drums'||clip.notes.length)track.clips.push(clip);
  }
  return track;
 });
 for(const [name,volume,color] of [['LEAD VOX',-3,'#ca909a'],['BACKS',-7,'#8fa7c4'],['ADLIBS',-9,'#b1a584']]){const t=makeTrack('keys');Object.assign(t,{name,type:'audio',color,volume,instrument:{},clips:[]});tracks.push(t);}
 // Demo-only safety headroom. A 0 dB/+1.5 dB master clips when the
 // kick, bass and layered polyphonic parts sum; do not alter user projects.
 // The existing PEAK stage is a last-resort guard shared by Play and WAV export.
 const masterVolume=({nocturne:-9,soleil:-9,brume:-9})[style];
 const mastering={inserts:['peak'],peak:{enabled:true,drive:0,ceiling:-1.5,release:140}};
 return {version:1,demo:true,demoRevision:4,name:template.name,bpm:template.bpm,bars:16,swing:template.swing,masterVolume,mastering,recording:{gainDb:0,autoLevel:true},pianoKey:spec.key,pianoScale:spec.scale,keyName:spec.keyName,sections,tracks};
}
