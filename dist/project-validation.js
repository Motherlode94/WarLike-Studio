// Validation and repair of a project before Studio uses it: a file opened from disk, a cloud
// copy or a restored version. Anything out of range is clamped or replaced, and a project
// that cannot be trusted throws. `assets` is the map of decoded audio, used to bound sampler slices.
import {DRUM_VOICES,INSTRUMENTS,effectDefinition,ensurePlugins,instrumentDefinition} from './plugins.js';
import {MAX_BARS,normaliseRouting} from './studio-model.js';
import {MAX_PATTERN_BARS,MAX_PATTERN_STEPS,normalizeNotes} from './piano-model.js';
import {automationParameters} from './studio-workflow.js';
import {clampClipGain,recordingSettings} from './recording.js';
import {masteringSettings} from './mastering.js';
import {normaliseCurve} from './automation.js';
import {normaliseFolders} from './signature-model.js';
import {normaliseGroups} from './mix-groups.js';
import {normaliseIo} from './io-setup.js';
import {normaliseMarkers} from './markers.js';
import {normaliseVcas} from './trim-vca.js';
import {sliceSettings} from './sampler.js';

export function validateProject(p,assets=new Map()){
  if(p&&Array.isArray(p.tracks)){normaliseVcas(p);normaliseIo(p);normaliseGroups(p);normaliseMarkers(p);}
  if(!p||p.version!==1||!Array.isArray(p.tracks)||!p.tracks.length||p.tracks.length>64)throw new Error('Projet Warlike Studio non reconnu.');
  if(!Number.isFinite(p.bpm)||p.bpm<40||p.bpm>240||!Number.isInteger(p.bars)||p.bars<1||p.bars>MAX_BARS||typeof p.name!=='string')throw new Error('Paramètres du projet invalides.');
  const audio=p.audioSetup||{};p.audioSetup={deviceId:typeof audio.deviceId==='string'?audio.deviceId.slice(0,500):'',channel:['1','2','stereo'].includes(audio.channel)?audio.channel:'1',monitor:audio.monitor===true,monitorLevelDb:Math.max(-36,Math.min(-6,Number.isFinite(Number(audio.monitorLevelDb))?Number(audio.monitorLevelDb):-18)),monitorLevel2Db:Math.max(-36,Math.min(-6,Number.isFinite(Number(audio.monitorLevel2Db))?Number(audio.monitorLevel2Db):-18)),latencyMs:Math.max(-500,Math.min(1000,Number.isFinite(audio.latencyMs)?audio.latencyMs:0)),keepTakes:audio.keepTakes!==false};p.delayCompensation=p.delayCompensation!==false;
  p.patterns=(Array.isArray(p.patterns)?p.patterns:[]).slice(0,128).filter(a=>a&&typeof a.id==='string').map(a=>({...a,name:String(a.name||'Pattern').slice(0,60),bars:Math.max(1,Math.min(MAX_PATTERN_BARS,Math.round(Number(a.bars)||2))),channels:a.channels&&typeof a.channels==='object'?a.channels:{}}));for(const pat of p.patterns)for(const data of Object.values(pat.channels)){if(data.notes)data.notes=normalizeNotes(data.notes,pat.bars*16);if(data.pattern)for(const voice of Object.keys(data.pattern))data.pattern[voice]=Array.from({length:pat.bars*16},(_,i)=>Math.max(0,Math.min(1,Number(data.pattern[voice]?.[i])||0)));}
  p.swing=Math.max(0,Math.min(75,Number(p.swing)||0));p.recording=recordingSettings(p.recording);p.mastering=masteringSettings(p.mastering);
  const trackIds=new Set(),clipIds=new Set();
  for(const tr of p.tracks){if(!['audio','bus','instrument',...Object.keys(INSTRUMENTS)].includes(tr.type)||typeof tr.id!=='string'||trackIds.has(tr.id)||!Array.isArray(tr.clips)||tr.clips.length>512)throw new Error('Piste invalide.');trackIds.add(tr.id);if(!/^[a-z0-9]+$/i.test(tr.id))throw new Error('Identifiant de piste invalide.');if(!/^#[0-9a-f]{6}$/i.test(tr.color))tr.color='#94b7aa';tr.name=String(tr.name).slice(0,60);tr.volume=Math.max(-48,Math.min(12,Number(tr.volume)||0));tr.pan=Math.max(-1,Math.min(1,Number(tr.pan)||0));tr.mute=!!tr.mute;tr.solo=!!tr.solo;ensurePlugins(tr);
    for(const [key,def] of Object.entries(tr.effects).map(([id])=>[id,effectDefinition(id)])){const state=tr.effects[key]||{};for(const c of def.controls)state[c.key]=Math.max(c.min,Math.min(c.max,(Number.isFinite(state[c.key])?state[c.key]:c.default)));state.enabled=state.enabled===true&&tr.inserts.includes(key);tr.effects[key]=state;}
    if(tr.type==='sampler'){const a=assets.get(tr.sampler?.assetId);tr.sampler=sliceSettings(tr.sampler,a?.buffer.duration||Math.max(0,...(tr.sampler?.markers||[]).filter(Number.isFinite)));}
    tr.playlists=(Array.isArray(tr.playlists)?tr.playlists:[]).slice(0,64).filter(l=>l&&typeof l.id==='string'&&Array.isArray(l.clips)&&l.clips.length<=512).map(l=>({...l,name:String(l.name||'Prise').slice(0,60),clips:l.clips.filter(c=>c&&typeof c.id==='string'&&Number.isFinite(c.start)&&c.start>=0&&Number.isFinite(c.length)&&c.length>0&&c.start+c.length<=MAX_BARS+.01&&typeof c.audioId==='string')}));
    const params=automationParameters(tr),curves={};for(const def of params)if(tr.automation?.curves?.[def.key])curves[def.key]=normaliseCurve(tr.automation.curves[def.key],def.min,def.max,p.bars);tr.automation={mode:['read','write'].includes(tr.automation?.mode)?tr.automation.mode:'off',curves};
    for(const c of instrumentDefinition(tr.type)?.controls||[])tr.instrument[c.key]=Math.max(c.min,Math.min(c.max,(Number.isFinite(tr.instrument[c.key])?tr.instrument[c.key]:c.default)));
    tr.tune={key:Math.round(Math.max(0,Math.min(11,Number(tr.tune.key)||0))),scale:['minor','major','chromatic'].includes(tr.tune.scale)?tr.tune.scale:'minor',speed:Math.max(0,Math.min(250,Number(tr.tune.speed)||0)),amount:Math.max(0,Math.min(1,Number(tr.tune.amount)||0)),mix:Math.max(0,Math.min(1,Number(tr.tune.mix)||0))};
    for(const c of tr.clips){if(typeof c.id!=='string'||!(/^[a-z0-9]+$/i.test(c.id)||/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(c.id))||clipIds.has(c.id)||!Number.isFinite(c.start)||c.start<0||!Number.isFinite(c.length)||c.length<=0||c.start+c.length>MAX_BARS+.01)throw new Error('Clip invalide.');clipIds.add(c.id);c.name=String(c.name).slice(0,100);
      if(c.audioId&&typeof c.audioId!=='string')throw new Error('Référence audio invalide.');c.gainDb=clampClipGain(c.gainDb);c.fadeIn=Math.max(0,Math.min(60,Number.isFinite(c.fadeIn)?c.fadeIn:.005));c.fadeOut=Math.max(0,Math.min(60,Number.isFinite(c.fadeOut)?c.fadeOut:.005));c.fadeCurve=c.fadeCurve==='equalPower'?'equalPower':'linear';c.sourceOffset=Math.max(0,Number.isFinite(c.sourceOffset)?c.sourceOffset:0);c.patternOffset=Math.max(0,Number.isFinite(c.patternOffset)?c.patternOffset:0);
      if(tr.type==='drums'&&!c.audioId){c.patternSteps=Math.max(16,Math.min(MAX_PATTERN_STEPS,Math.round(Number(c.patternSteps))||16));c.pattern=Object.fromEntries(Object.keys(DRUM_VOICES).map(v=>[v,Array.from({length:c.patternSteps},(_,i)=>Math.max(0,Math.min(1,Number(c.pattern?.[v]?.[i])||0)))]));}
      if(tr.type!=='drums'&&tr.type!=='bus'&&!c.audioId){c.patternSteps=Math.max(16,Math.min(MAX_PATTERN_STEPS,Math.round(Number(c.patternSteps))||32));c.notes=normalizeNotes(c.notes,c.patternSteps);}
    }
  }normaliseRouting(p);normaliseFolders(p);
}
