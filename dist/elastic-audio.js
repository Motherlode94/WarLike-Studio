// Elastic Audio, after Pro Tools: a per-track algorithm and a non-destructive per-clip
// stretch ratio (output length / source length).
// - Polyphonic, Rhythmic, Monophonic, X-Form: pitch kept (WSOLA with a profile per
//   algorithm), rendered in the background and cached; until the render is ready the
//   clip previews in Varispeed, like Pro Tools' real-time preview before rendering.
// - Varispeed: tape-style, speed and pitch change together (playbackRate), no render.
// - Elastic tracks follow the session tempo (tick-based): on a tempo change their
//   clips keep their bar positions and the stretch ratio absorbs the change.
// Tracks without `elastic` and clips without `stretch` play exactly as before.
export const ELASTIC_MODES=[
  ['polyphonic','Polyphonic','Mix, accords, matière complexe'],
  ['rhythmic','Rhythmic','Batterie, percussions : transitoires préservés'],
  ['monophonic','Monophonic','Voix seule, basse, instrument mono'],
  ['varispeed','Varispeed','Effet bande : vitesse et hauteur liées'],
  ['xform','X-Form','Meilleure qualité, calcul plus long (hors temps réel)']
];
export const STRETCH_MIN=.5,STRETCH_MAX=2;
const MODES=new Set(ELASTIC_MODES.map(m=>m[0]));
export const elasticMode=track=>MODES.has(track?.elastic)?track.elastic:null;
export function clipStretch(track,clip){const r=Number(clip?.stretch);return elasticMode(track)&&Number.isFinite(r)&&r>=STRETCH_MIN&&r<=STRETCH_MAX?r:1;}
export const elasticKey=(clip,ratio,mode)=>clip.audioId+'|'+ratio.toFixed(5)+'|'+mode;
export const needsRender=(track,clip)=>{const r=clipStretch(track,clip),m=elasticMode(track);return !!clip.audioId&&Math.abs(r-1)>1e-6&&m&&m!=='varispeed';};

// How to play a clip: buffer, playback rate and the buffer offset for a given source
// offset (seconds in the original file) and elapsed output time inside the clip.
export function voicePlan(track,clip,asset,cache){
  const ratio=clipStretch(track,clip),mode=elasticMode(track);
  if(Math.abs(ratio-1)<=1e-6)return {buffer:asset.buffer,rate:1,offset:(source,elapsed)=>source+elapsed};
  const rendered=mode!=='varispeed'?cache?.get(elasticKey(clip,ratio,mode)):null;
  if(rendered&&!(rendered instanceof Promise))return {buffer:rendered,rate:1,offset:(source,elapsed)=>source*ratio+elapsed,rendered:true};
  return {buffer:asset.buffer,rate:1/ratio,offset:(source,elapsed)=>source+elapsed/ratio,preview:mode!=='varispeed'};
}

// Time Compression / Expansion trim: the clip takes `length` bars and its audio is
// stretched to fit, keeping the same source range.
export function applyTce(track,clip,length){
  const old=Number(clip.length);if(!(old>0)||!(length>0))return false;
  const next=clipStretch(track,clip)*length/old;
  if(next<STRETCH_MIN-1e-9||next>STRETCH_MAX+1e-9)return false;
  if(!elasticMode(track))track.elastic='polyphonic';
  clip.length=length;if(Math.abs(next-1)<1e-6)delete clip.stretch;else clip.stretch=Math.round(next*1e6)/1e6;return true;
}

// Tempo conform for an elastic track: positions stay in bars, the ratio follows the
// tempo. Returns false when the new ratio would leave the 50–200 % range (the caller
// then keeps the sample-based behaviour for that clip).
export function conformClip(track,clip,oldBpm,newBpm){
  if(!clip.audioId||!elasticMode(track))return false;
  const next=clipStretch(track,clip)*oldBpm/newBpm;
  if(next<STRETCH_MIN||next>STRETCH_MAX)return false;
  if(Math.abs(next-1)<1e-6)delete clip.stretch;else clip.stretch=Math.round(next*1e6)/1e6;return true;
}
