// Chord progression model, after FL Studio's Chord Progression tool (piano roll):
// generate (Start over / Rework with locked chords), Count, Octave, Length,
// Conventional ↔ Adventurous, chord names as letters or Roman numerals, per-chord
// Lock / Regenerate / Alternatives / Invert / Transpose / Voicing, progression presets
// by feeling, "Type in progression" (letters or numerals, separators | - , or space),
// and Performance: Arp, Chop, Humanize, Bassline. Accept writes ordinary notes.
const NAMES=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const LETTER={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
export const QUALITIES={
  maj:{iv:[0,4,7],suffix:''},min:{iv:[0,3,7],suffix:'m'},dim:{iv:[0,3,6],suffix:'dim'},aug:{iv:[0,4,8],suffix:'aug'},
  sus2:{iv:[0,2,7],suffix:'sus2'},sus4:{iv:[0,5,7],suffix:'sus4'},
  maj7:{iv:[0,4,7,11],suffix:'maj7'},min7:{iv:[0,3,7,10],suffix:'m7'},dom7:{iv:[0,4,7,10],suffix:'7'},m7b5:{iv:[0,3,6,10],suffix:'m7b5'},dim7:{iv:[0,3,6,9],suffix:'dim7'},
  add9:{iv:[0,4,7,14],suffix:'add9'},madd9:{iv:[0,3,7,14],suffix:'madd9'},maj9:{iv:[0,4,7,11,14],suffix:'maj9'},min9:{iv:[0,3,7,10,14],suffix:'m9'},dom9:{iv:[0,4,7,10,14],suffix:'9'},
  min6:{iv:[0,3,7,9],suffix:'m6'},maj6:{iv:[0,4,7,9],suffix:'6'}
};
const MODE_SCALES={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10]};
// Accidentals in numerals are read against the parallel major (bVI/bVII in a minor key are its own VI/VII).
const MAJOR=MODE_SCALES.major;
const effectiveAccidental=(scale,degree,acc)=>acc<0&&(MODE_SCALES[scale]||MODE_SCALES.minor)[degree]<MAJOR[degree]?0:acc;
export const VOICINGS=[['block','Bloc'],['open','Ouvert'],['octave','Octave'],['stacked','Empilé']];
export const FEELINGS={
  'Joyeux':[['I','V','vi','IV'],['I','IV','V','IV'],['I','vi','IV','V'],['IV','I','V','vi']],
  'Triste':[['vi','IV','I','V'],['i','VI','III','VII'],['i','iv','VI','V'],['i','VII','VI','VII']],
  'Sombre / trap':[['i','VI','VII','i'],['i','iv','i','VI'],['i','bII','i','VII'],['i','VI','iv','V']],
  'Rêveur / R&B':[['IVmaj7','iii7','vi7','V'],['Imaj7','vi7','ii7','V7'],['ii9','V9','Imaj9','vi9'],['vi9','IVmaj7','Imaj7','V']],
  'Épique':[['i','VI','III','VII'],['VI','VII','i','i'],['i','v','VI','IV'],['I','bVII','IV','I']],
  'Tendu':[['i','bII','V','i'],['i','iv','V7','i'],['i','viidim','i','V7'],['iv','V','i','bVI']],
  'Afro / amapiano':[['ii7','V','Imaj7','vi7'],['vi','IV','I','V'],['ii7','iii7','IVmaj7','V'],['i7','iv7','VII','III']],
  'Jazz':[['ii7','V7','Imaj7','Imaj7'],['iii7','vi7','ii7','V7'],['Imaj7','VI7','ii7','V7'],['ii7','bII7','Imaj7','vi7']]
};
const ROMAN=['I','II','III','IV','V','VI','VII'];
const clampMidi=n=>Math.max(0,Math.min(127,n));
const id=()=>Math.random().toString(36).slice(2,10);
export const noteName=pc=>NAMES[((pc%12)+12)%12];

export function diatonicQuality(scale,degree,sevenths=false){
  const s=MODE_SCALES[scale]||MODE_SCALES.minor,at=i=>s[i%7]+12*Math.floor(i/7);
  const third=at(degree+2)-at(degree),fifth=at(degree+4)-at(degree),seventh=at(degree+6)-at(degree);
  const tri=third===4?(fifth===8?'aug':'maj'):(fifth===6?'dim':'min');
  if(!sevenths)return tri;
  return tri==='maj'?(seventh===11?'maj7':'dom7'):tri==='min'?'min7':tri==='dim'?(seventh===10?'m7b5':'dim7'):'maj7';
}
export function chordRoot(key,scale,degree,accidental=0){const s=MODE_SCALES[scale]||MODE_SCALES.minor;return ((key+s[((degree%7)+7)%7]+accidental)%12+12)%12;}

// One chord object: {id, root (pitch class), quality, degree?, accidental?, inversion, voicing, transpose, locked, bass?}
export function makeChord(root,quality,extra={}){return {id:id(),root:((root%12)+12)%12,quality:QUALITIES[quality]?quality:'maj',inversion:0,voicing:'block',transpose:0,locked:false,...extra};}
export function diatonicChord(key,scale,degree,{sevenths=false,accidental=0,quality}={}){return makeChord(chordRoot(key,scale,degree,accidental),quality||diatonicQuality(scale,degree,sevenths),{degree,accidental});}

export function chordLabel(chord,key,scale,mode='letters'){
  const q=QUALITIES[chord.quality]||QUALITIES.maj;
  const slash=Number.isInteger(chord.bass)&&chord.bass!==chord.root?'/'+noteName(chord.bass):'';
  if(mode!=='roman')return noteName(chord.root)+q.suffix+slash;
  const s=MODE_SCALES[scale]||MODE_SCALES.minor,rel=((chord.root-key)%12+12)%12;let deg,offset;
  // Degree from how the chord was written (numeral or letter name), so F# in A minor reads #vi and Bb reads bII.
  if(Number.isInteger(chord.degree))deg=((chord.degree%7)+7)%7;
  else if(Number.isInteger(chord.letter))deg=((chord.letter-'CDEFGAB'.indexOf(NAMES[key][0]))%7+7)%7;
  if(deg===undefined){deg=s.indexOf(rel);if(deg<0)deg=s.indexOf((rel+1)%12);}
  offset=((rel-s[deg])%12+12)%12;if(offset>6)offset-=12;
  const acc=offset<0?'b'.repeat(-offset):'#'.repeat(offset);
  const minorish=['min','dim','min7','m7b5','dim7','min9','madd9','min6'].includes(chord.quality);let r=ROMAN[deg];if(minorish)r=r.toLowerCase();
  const tail=chord.quality==='dim'?'°':chord.quality==='aug'?'+':minorish?q.suffix.replace(/^m/,''):q.suffix;
  return acc+r+tail+slash;
}

// Parse one token: letter names (Am7, F#maj7, Bbsus4, C/E) or Roman numerals (vi, bVII, V7, ii9, viidim, IVmaj7).
const SUFFIX=[['maj9','maj9'],['maj7','maj7'],['m7b5','m7b5'],['dim7','dim7'],['madd9','madd9'],['add9','add9'],['sus2','sus2'],['sus4','sus4'],['dim','dim'],['°','dim'],['aug','aug'],['+','aug'],['m9','min9'],['m7','min7'],['m6','min6'],['9','dom9'],['7','dom7'],['6','maj6'],['m','min'],['','maj']];
function readSuffix(rest,minorBase){
  for(const [s,q] of SUFFIX)if(rest===s){if(!minorBase)return q;return {maj7:'min7',dom7:'min7',dom9:'min9',maj9:'min9',maj6:'min6',add9:'madd9',maj:'min',min:'min'}[q]||q;}
  return null;
}
export function parseChord(token,key=0,scale='minor'){
  const t=token.trim();if(!t)return null;
  const [main,slash]=t.split('/');
  let m=/^([A-G])([#b]?)(.*)$/.exec(main);
  if(m){const q=readSuffix(m[3],false);if(!q)return null;const root=LETTER[m[1]]+(m[2]==='#'?1:m[2]==='b'?-1:0);const chord=makeChord(root,q,{letter:'CDEFGAB'.indexOf(m[1])});if(slash){const b=/^([A-G])([#b]?)$/.exec(slash);if(!b)return null;chord.bass=((LETTER[b[1]]+(b[2]==='#'?1:b[2]==='b'?-1:0))%12+12)%12;}return chord;}
  m=/^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/.exec(main);
  if(m){const degree=ROMAN.indexOf(m[2].toUpperCase()),minor=m[2]===m[2].toLowerCase(),acc=m[1]==='b'?-1:m[1]==='#'?1:0;let q=readSuffix(m[3],minor);if(!q)return null;const eff=effectiveAccidental(scale,degree,acc);return makeChord(chordRoot(key,scale,degree,eff),q,{degree,accidental:eff});}
  return null;
}
export function parseProgression(text,key=0,scale='minor'){
  const tokens=String(text||'').split(/[|\-,\s]+/).filter(Boolean);if(!tokens.length)throw Error('Tape une progression, par ex. « vi IV I V » ou « Am | F | C | G ».');
  const chords=tokens.map(tok=>{const c=parseChord(tok,key,scale);if(!c)throw Error('Accord non reconnu : « '+tok+' ».');return c;});
  if(chords.length>16)throw Error('16 accords maximum.');return chords;
}

// Weighted transitions between scale degrees (0 = tonic). Conventional moves first;
// "adventurous" raises the weight of rarer moves, borrowed chords and extensions.
const MOVES={0:[[3,5],[4,5],[5,4],[1,2],[2,1]],1:[[4,6],[6,1],[3,1]],2:[[5,4],[3,3],[1,1]],3:[[4,5],[0,4],[1,3],[5,1]],4:[[0,6],[5,4],[3,1]],5:[[3,5],[1,4],[4,3],[2,1]],6:[[0,5],[2,2],[5,1]]};
export function pick(weights,rnd){const total=weights.reduce((a,[,w])=>a+w,0);let r=rnd()*total;for(const [v,w] of weights){if((r-=w)<0)return v;}return weights[weights.length-1][0];}
export function seeded(seed){let s=seed>>>0||1;return ()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return ((s>>>0)%100000)/100000;};}
export function generateProgression({key=0,scale='minor',count=4,adventure=.3,previous=[],rnd=Math.random}={}){
  const out=[];let degree=previous[0]?.locked?previous[0].degree??0:0;
  for(let i=0;i<count;i++){
    const kept=previous[i];if(kept?.locked){out.push(kept);degree=kept.degree??degree;continue;}
    if(i>0){const options=MOVES[degree].map(([d,w])=>[d,w*(1-adventure)+(adventure*3)]);degree=pick(options,rnd);}
    const sevenths=rnd()<adventure*.8,borrowed=rnd()<adventure*.35;
    let chord;
    if(borrowed&&i>0){const b=pick([[[5,-1,'maj'],2],[[6,-1,'maj'],2],[[3,0,scale==='major'?'min':'maj'],1],[[1,-1,'maj'],1]],rnd);chord=diatonicChord(key,scale,b[0],{accidental:effectiveAccidental(scale,b[0],b[1]),quality:b[2]});}
    else chord=diatonicChord(key,scale,degree,{sevenths});
    if(rnd()<adventure*.5)chord.inversion=Math.floor(rnd()*3);
    if(rnd()<adventure*.3&&['maj','min'].includes(chord.quality))chord.quality=chord.quality==='maj'?pick([['add9',2],['sus2',1],['sus4',1],['maj9',1]],rnd):pick([['madd9',2],['min9',1],['min7',2]],rnd);
    out.push(chord);
  }
  return out;
}
// Alternatives for one chord (right-click > Show alternatives): same root, other qualities, then substitutes.
export function alternatives(chord,key,scale){
  const same=['maj','min','sus2','sus4','maj7','min7','dom7','add9','madd9','maj9','min9'].filter(q=>q!==chord.quality).map(q=>({...chord,id:id(),quality:q}));
  const rel=[3,-3,5,7].map(i=>{const r=(chord.root+i+12)%12,s=MODE_SCALES[scale]||MODE_SCALES.minor,deg=s.indexOf(((r-key)%12+12)%12);return deg>=0?diatonicChord(key,scale,deg):null;}).filter(Boolean);
  return [...same,...rel].slice(0,12);
}

// Pitches of a chord in a given octave (C4 = 60 -> octave 4), with inversion and voicing.
export function chordPitches(chord,octave=4){
  const base=12*(octave+1)+chord.root+(chord.transpose||0)*12;
  let n=(QUALITIES[chord.quality]||QUALITIES.maj).iv.map(i=>base+i);
  for(let i=0;i<(chord.inversion||0)%n.length;i++){const low=n.shift();n.push(low+12);}
  n.sort((a,b)=>a-b);
  if(chord.voicing==='open'&&n.length>=3){n[1]+=12;n.sort((a,b)=>a-b);}
  else if(chord.voicing==='octave')n.push(n[0]+12);
  else if(chord.voicing==='stacked'){const top=n[n.length-1];n.push(top+((QUALITIES[chord.quality]?.iv.includes(10)||QUALITIES[chord.quality]?.iv.includes(11))?7:10));}
  return n.map(clampMidi);
}

// Render to piano-roll notes. length = steps (1/16) per chord.
export function progressionNotes(chords,{octave=4,length=16,start=0,velocity=.8,bassline=false,arp=null,chop=null,humanize=0,rnd=Math.random}={}){
  const notes=[];
  chords.forEach((c,i)=>{
    const at=start+i*length,pitches=chordPitches(c,octave),vel=()=>Math.max(.05,Math.min(1,velocity+(humanize?(rnd()-.5)*humanize*.4:0)));
    if(arp){const seq=arp.dir==='down'?[...pitches].reverse():arp.dir==='updown'?[...pitches,...pitches.slice(1,-1).reverse()]:pitches;const rate=arp.rate||2;for(let s=0,k=0;s<length;s+=rate,k++)notes.push({id:id(),step:at+s,midi:seq[k%seq.length],len:Math.min(rate,length-s),velocity:vel()});}
    else if(chop){const rate=chop.rate||4,gate=chop.gate??.75;for(let s=0;s<length;s+=rate)for(const m of pitches)notes.push({id:id(),step:at+s,midi:m,len:Math.max(1,Math.round(rate*gate)),velocity:vel()});}
    else for(const m of pitches)notes.push({id:id(),step:at,midi:m,len:length,velocity:vel()});
    if(bassline||c.bass!==undefined){const root=c.bass??c.root;notes.push({id:id(),step:at,midi:clampMidi(12*octave+root),len:length,velocity:Math.min(1,velocity+.05)});}
  });
  return notes;
}
