// AE.20 — Export certification.
//
// A certified export proves three things, measured on the export itself:
//  1. reproducible: every file is rendered twice and the two renders differ by at most REPRO_LIMIT_DB.
//     Web Audio does not promise bit-identical renders: its vector maths can round the last bit of a
//     float differently from one render to the next (measured: −147 dBFS). Anything at or below
//     −120 dBFS is far under the noise floor of a 16-bit file and of any real converter;
//  2. complete: in a stems export, the stems that reach the master add up to the master input
//     (null test), so nothing is lost or counted twice by the routing;
//  3. documented: a report (JSON and text) lists the settings, the DSP revision, each file's levels and
//     digests, and the result of every check.
// PCM dither is seeded (wav.js), so the WAV bytes are reproducible too.
export const CERTIFICATION_VERSION=1;
// Below this residual the stems are considered to sum to the mix (float rounding of the summing bus).
export const NULL_TEST_LIMIT_DB=-90;
export const REPRO_LIMIT_DB=-120;
// Largest sample difference between two renders, in dBFS (−Infinity when identical).
export function renderDifferenceDb(a,b){
 if(!a||!b||a.numberOfChannels!==b.numberOfChannels||a.length!==b.length||a.sampleRate!==b.sampleRate)return Infinity;
 let d=0;for(let c=0;c<a.numberOfChannels;c++){const x=a.getChannelData(c),y=b.getChannelData(c);for(let i=0;i<x.length;i++){const q=Math.abs(x[i]-y[i]);if(q>d)d=q;}}
 return d===0?-Infinity:20*Math.log10(d);
}
export const isReproducible=diffDb=>diffDb===-Infinity||diffDb<=REPRO_LIMIT_DB;

// 64-bit digest of the Float32 PCM (two FNV-1a 32-bit lanes over the sample bits), as 16 hex digits.
export function pcmDigest(buffer){
 let a=0x811c9dc5,b=0x01000193^0x9e3779b9;
 const mix=(h,x)=>Math.imul(h^x,0x01000193)>>>0;
 a=mix(a,buffer.numberOfChannels);a=mix(a,buffer.length);a=mix(a,buffer.sampleRate|0);
 for(let c=0;c<buffer.numberOfChannels;c++){
  const d=buffer.getChannelData(c),u=new Uint32Array(d.buffer,d.byteOffset,d.length);
  for(let i=0;i<u.length;i++){const x=u[i];a=mix(a,x);b=mix(b,(x<<13|x>>>19)^i);}
 }
 return a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
}

// Seeded TPDF source for dither: same values as (random − random), from a fixed seed.
export function seededTpdf(seed=0x2545f491){
 let s=seed>>>0||1;const next=()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};
 return ()=>next()-next();
}

// Destinations of a stems export whose output feeds the master directly: their sum is the master input.
export function masterInputDestinations(project){
 const tracks=project?.tracks||[],ids=new Set(tracks.map(t=>t.id));
 return tracks.filter(t=>{const out=t.output||'master';return out==='master'||!ids.has(out);}).map(t=>t.id);
}

// Adds a render into a running sum (Float64 per channel, length of the longest render).
export function createStemSum(){
 let channels=null,length=0,rate=0,count=0;
 return {
  add(buffer){
   if(!channels){channels=Array.from({length:buffer.numberOfChannels},()=>new Float64Array(buffer.length));length=buffer.length;rate=buffer.sampleRate;}
   if(buffer.sampleRate!==rate)throw Error('Stems à des fréquences différentes.');
   for(let c=0;c<channels.length;c++){const src=buffer.getChannelData(Math.min(c,buffer.numberOfChannels-1)),dst=channels[c],n=Math.min(length,src.length);for(let i=0;i<n;i++)dst[i]+=src[i];}
   count++;
  },
  get count(){return count;},
  // Residual of (reference − sum), in dB relative to the reference peak, over the shorter length.
  residualDb(reference){
   if(!channels)return null;let peak=0,err=0;
   for(let c=0;c<channels.length;c++){const ref=reference.getChannelData(Math.min(c,reference.numberOfChannels-1)),sum=channels[c],n=Math.min(ref.length,sum.length);
    for(let i=0;i<n;i++){peak=Math.max(peak,Math.abs(ref[i]));err=Math.max(err,Math.abs(ref[i]-sum[i]));}}
   if(peak===0)return err===0?-Infinity:0;
   return err===0?-Infinity:20*Math.log10(err/peak);
  }
 };
}

// The project the null test compares with: the master input, i.e. the mix without the master chain.
export function masterInputProject(project){
 const p=structuredClone(project);p.masterVolume=0;p.mastering={...(p.mastering||{}),bypass:true};return p;
}

const round=(x,d=2)=>Number.isFinite(x)?Number(x.toFixed(d)):x===-Infinity?'-inf':null;
export function certificationReport({project,settings,files,nullTest=null,studioVersion='',dspRevision=1,createdAt=new Date().toISOString()}){
 const reproducible=files.every(f=>f.reproducible);
 const nullPassed=nullTest==null||nullTest.residualDb===-Infinity||nullTest.residualDb<=NULL_TEST_LIMIT_DB;
 const blocked=files.some(f=>f.quality?.status==='blocked');
 const status=reproducible&&nullPassed&&!blocked?'certified':'not certified';
 return {
  certification:CERTIFICATION_VERSION,status,createdAt,studioVersion,project:{name:project?.name||'',bpm:project?.bpm,bars:project?.bars,dspRevision},
  settings,
  checks:{reproducible,reproducibleLimitDb:REPRO_LIMIT_DB,nullTest:nullTest&&{stems:nullTest.stems,residualDb:round(nullTest.residualDb,1),limitDb:NULL_TEST_LIMIT_DB,passed:nullPassed},quality:!blocked},
  files:files.map(f=>({name:f.name,source:f.source,frames:f.frames,seconds:round(f.frames/settings.sampleRate,3),pcmDigest:f.digest,secondRenderDiffDb:round(f.diffDb,1),reproducible:f.reproducible,sha256:f.sha256||null,peakDb:f.quality?.peakDb??null,truePeakDb:f.quality?.truePeakDb??null,lufs:f.quality?.lufs??null,quality:f.quality?.status??null}))
 };
}
export function certificationText(report){
 const yes=v=>v?'oui':'NON',s=report.settings,lines=[
  'WARLIKE STUDIO · CERTIFICAT D’EXPORT (AE.20)',
  'Statut : '+(report.status==='certified'?'CERTIFIÉ':'NON CERTIFIÉ'),
  'Projet : '+report.project.name+' · '+report.project.bpm+' BPM · révision DSP '+report.project.dspRevision,
  'Date : '+report.createdAt+(report.studioVersion?' · Studio '+report.studioVersion:''),
  'Réglages : '+s.mode+' · '+s.processing+' · '+s.sampleRate+' Hz · '+s.bits+' bits · mesures '+(s.startBar+1)+'–'+(s.endBar+1)+' · queues '+yes(s.tail)+' · dither '+(s.dither?'TPDF à graine fixe':'non'),
  '',
  'Reproductible (deux rendus, écart ≤ '+report.checks.reproducibleLimitDb+' dBFS) : '+yes(report.checks.reproducible),
  ...(report.checks.nullTest?['Null test (stems vers le master = entrée du master) : '+yes(report.checks.nullTest.passed)+' · résidu '+report.checks.nullTest.residualDb+' dB (limite '+report.checks.nullTest.limitDb+' dB, '+report.checks.nullTest.stems+' stems)']:[]),
  'Contrôle qualité (PCM fini, pas d’écrêtage) : '+yes(report.checks.quality),
  '',
  'Fichiers :'
 ];
 for(const f of report.files)lines.push('- '+f.name+' · '+f.seconds+' s · crête '+f.peakDb+' dBFS · true peak '+f.truePeakDb+' dBTP · '+f.lufs+' LUFS · écart entre rendus '+f.secondRenderDiffDb+' dBFS'+(f.reproducible?'':' (TROP GRAND)')+' · PCM '+f.pcmDigest+(f.sha256?' · SHA-256 '+f.sha256:''));
 lines.push('','Ce certificat atteste des contrôles automatiques ci-dessus sur ce rendu. Il ne remplace pas une écoute, ni les exigences propres à un distributeur.');
 return lines.join('\n');
}
export async function sha256Hex(blob){
 if(!globalThis.crypto?.subtle||!blob)return null;
 const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
 return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
