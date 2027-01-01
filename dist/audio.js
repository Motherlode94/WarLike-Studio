import {noteIgnored} from './ignored-errors.js';
import {routeOutput,savedOutput,saveOutput,activeOutput,normalizeOutput} from './output-device.js';
import {butterQ,DSP_REVISION} from './filter-q.js';import {instrumentTrackIsStereo} from './stereo-instruments.js';import {seededNoise} from './seeded-noise.js';import {calibrationStage,calibrationGain} from './analog-calibration.js';import {dryAlignment,oversamplingCompensated,measureOversamplingLatency} from './oversampling-latency.js';
import {masterRackLatency} from './master-rack-model.js';
import {createCompressor} from './compressor-audio.js';
import {dynamicsLatency,lowLatencyEffects} from './dynamics-timing.js';
import {createLiveVoice,LIVE_NOTE_SECONDS,LIVE_VOICE} from './live-voice.js';
import {createDirectMonitor} from './direct-monitor.js';
import {SessionPreview} from './session-preview.js';
import {expansionVoice} from './wl-expansion-voices.js';
import {originsVoice} from './origins.js';
import {loopBounds,loopPosition} from './loop-range.js';
import {hasTempoMap,tempoAtStep,tempoSegments,spanSeconds,clickAt} from './tempo-map.js';
import {recordingHorizon} from './recording-horizon.js';
import {playBaileDrum,isRecordedDrumKit} from './baile-drum-voices.js';
import {warlikeInstrumentVoice} from './wl-instrument-voices.js';
import {hardiInstrumentVoice} from './hardi-audio.js';
import {playWLVocal} from './wl-vocal-voices.js';
import {loadRecordedDrumKit,playRecordedDrum} from './recorded-drum-kits.js';
import {instrumentVoice} from './instrument-voices.js';
import {prepareStudioContext} from './studio-pack-audio.js';
import {createReverbStage,syncAlgoReverb,disposeReverbStage} from './reverb-audio.js';
import {bindImpulseResolver} from './exo-audio.js';
import {usesConsoleStrip,consoleLaw} from './console-dsp.js';
import {instrumentTrimGain,instrumentTrimDb} from './instrument-levels.js';
import {upgradeProject} from './project-upgrade.js';
import {createConsoleStrip,syncConsoleStrip,disposeConsoleStrip} from './console-audio.js';
import {impulseTailSeconds} from './impulse-file.js';
import {samplerVoice} from './sampler.js';
import {ACOUSTIC_INSTRUMENTS} from './acoustic.js';
import {loadAcousticBank,acousticVoice} from './acoustic-audio.js';
import {exoVoice} from './exo-audio.js';
import {exoArpeggiate,exoChannelMap} from './exo.js';
import {resolvePatternClip,patternPlaybackProject} from './piano-model.js';
import {normaliseRouting,audibleIds,compensationDelays,routingLatency,fadeValue} from './studio-model.js';
import {bindings,automateParam,instrumentParamsAt} from './automation.js';
import {READS_CURVES,holdKey} from './automation-modes.js';
import {trackOffsetGain} from './trim-vca.js';
import {voicePlan,needsRender,clipStretch,elasticMode,elasticKey} from './elastic-audio.js';
import {reaches} from './studio-model.js';
import {noteVariance,hitVariance} from './humanize.js';
import {encodeWav} from './wav.js';
import {encodeWavBlob,writeWav} from './wav-export.js';
import {createPackProcessors,syncPackProcessors} from './pack-audio.js';
import {packTail} from './packs.js';
import {ensurePlugins,DRUM_VOICES,EFFECTS,pluginDefaults,effectType} from './plugins.js';
import {clampClipGain} from './recording.js';
import {createFactorySession,DRUM_GROOVES} from './content.js';
import {createMasterChain,syncMasterChain,masteringSettings} from './mastering.js';
import {renderScheduled} from './offline-schedule.js';
export const uid = () => Math.random().toString(36).slice(2, 11);
export const dbGain = db => Math.pow(10, db / 20);
export const midiHz = n => 440 * Math.pow(2, (n - 69) / 12);
export const noteName = n => ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const packTypes=tr=>tr.inserts.filter(id=>id&&!id.includes('__')&&!['color','sculpt','prism','glue','echo','aura'].includes(id)).sort();

export function defaultProject(){return createFactorySession('nocturne');}
export function emptyProject(){
  const track={id:uid(),name:'AUDIO 1',type:'audio',color:'#ca909a',volume:0,pan:0,mute:false,solo:false,clips:[]};ensurePlugins(track);
  return {version:1,dspRevision:DSP_REVISION,name:'Nouvelle session',bpm:120,bars:16,swing:0,masterVolume:0,recording:{gainDb:0,autoLevel:true},mastering:{inserts:[]},tracks:[track]};
}

// Output buffer of each mode. 'interactive' (about 10 ms) is for recording and live monitoring only: any hiccup of
// the computer longer than the buffer is heard as a cut, even with a single track. The browser's own 'playback'
// mode gives barely more (about 20 ms), so listening asks for a real one; it doubles after dropouts.
export const PLAYBACK_BUFFER=.1,PLAYBACK_BUFFER_MAX=.2;
export const latencyHintFor=(mode,seconds=PLAYBACK_BUFFER)=>mode==='stable'?seconds:mode;
export const SCHEDULE_AHEAD_LIVE=.14,SCHEDULE_AHEAD_PLAYBACK=.45;
const CLIP_EDGE_SECONDS=.004;

// Cut only the live clip envelope. Keep the track, clip gain automation and export untouched.
// Rebuild the interrupted linear segment because cancelScheduledValues removes its endpoint.
function releaseClip(src,voice,end) {
  const {ctx,start,gain,points}=voice;
  if(end>=voice.end)return;
  const at=Math.max(ctx.currentTime,start,end-CLIP_EDGE_SECONDS);
  if(at>=end){src.stop();voice.end=at;return;}
  while(points.length>1&&points.at(-2).time>=at)points.pop();
  const next=points.pop(),prev=points.at(-1);
  const value=prev?prev.value+(next.value-prev.value)*(at-prev.time)/(next.time-prev.time):next.value;
  gain.cancelScheduledValues(at);
  if(prev)gain.linearRampToValueAtTime(value,at);
  else gain.setValueAtTime(value,at);
  gain.linearRampToValueAtTime(0,end);
  points.push({time:at,value},{time:end,value:0});
  voice.end=end;
  src.stop(end);
}

export class AudioEngine {
  get masterVolume(){return this.getProject().masterVolume??-2;}
  set masterVolume(value){this.getProject().masterVolume=value;}
  constructor(getProject,getAssets) {
    this.clipEnvelopes=new WeakMap();
    this.getProject=getProject; this.getAssets=getAssets; this.ctx=null; this.playing=false;
    this.position=0; this.loop=true; this.metronome=false; if(!Number.isFinite(this.getProject().masterVolume))this.masterVolume=-2; this.channels=new Map(); this.voices=new Set();this.audioLevels=new Map(); this.scheduledStep=0;
    this.sessionPreview=new SessionPreview({
      now:()=>this.sessionPreviewContext?.currentTime||0,
      notify:state=>this.onSessionPreviewChange?.(state),
      render:async(plan,signal)=>{await this.initSessionPreviewContext();signal.throwIfAborted();return this.renderRange({project:plan.project,assets:new Map(),sampleRate:44100,startBar:plan.startBar,endBar:plan.endBar,tail:false,signal});},
      play:async(buffer,onEnded,signal)=>{
        const ctx=await this.initSessionPreviewContext();signal.throwIfAborted();
        const source=ctx.createBufferSource(),gain=ctx.createGain(),startedAt=ctx.currentTime+.025;
        source.buffer=buffer;source.connect(gain);gain.connect(ctx.destination);
        gain.gain.setValueAtTime(0,startedAt);gain.gain.linearRampToValueAtTime(.9,startedAt+.02);
        gain.gain.setValueAtTime(.9,startedAt+Math.max(.02,buffer.duration-.08));gain.gain.linearRampToValueAtTime(0,startedAt+buffer.duration);
        let finished=false;const finish=()=>{if(finished)return;finished=true;source.disconnect();gain.disconnect();onEnded();};
        source.addEventListener('ended',finish,{once:true});
        source.start(startedAt);
        return {startedAt,stop:()=>{if(finished)return;const t=ctx.currentTime;gain.gain.cancelAndHoldAtTime(t);gain.gain.linearRampToValueAtTime(0,t+.015);try{source.stop(t+.02);}catch{finish();}}};
      }
    });
  }
  async initSessionPreviewContext(){
    if(!this.sessionPreviewContext||this.sessionPreviewContext.state==='closed'){this.sessionPreviewContext=new AudioContext({latencyHint:PLAYBACK_BUFFER});await this.restoreOutput(this.sessionPreviewContext);}
    if(this.sessionPreviewContext.state==='suspended')await this.sessionPreviewContext.resume();
    return this.sessionPreviewContext;
  }
  previewSession(id){this.pause();return this.sessionPreview.preview(id);}
  async prepareInstrument(type,onProgress=()=>{}){if(!ACOUSTIC_INSTRUMENTS[type])return;await this.init();return this.prepareBank(this.ctx,type,onProgress);}
  async prepareBank(ctx,type,onProgress=()=>{}){this.instrumentBanks??=new Map();const bank=await loadAcousticBank(ctx,type,(done,total)=>{onProgress(done,total);if(done===0||done===total)this.onSampleStatus?.({type,done,total});});this.instrumentBanks.set(type,bank);return bank;}
  async prepareInstruments(ctx,project){for(const t of project.tracks)if(t.type==='sampler'&&!t.mute&&t.clips?.some(c=>c.notes?.length)&&(!t.sampler?.assetId||!this.getAssets().has(t.sampler.assetId)))throw Error('Charge un sample dans EXO Slice sur '+t.name+'.');const types=[...new Set(project.tracks.filter(t=>!t.mute&&t.clips?.length&&ACOUSTIC_INSTRUMENTS[t.type]).map(t=>t.type))];for(const type of types)await this.prepareBank(ctx,type);
    const acousticDrums=project.tracks.some(t=>t.type==='drums'&&!t.mute&&t.clips?.length&&isRecordedDrumKit(t.instrument?.kit||0));
    if(acousticDrums){
      this.recordedDrums=await loadRecordedDrumKit(ctx,{onProgress:(done,total)=>{if(done===total)this.onSampleStatus?.({type:'drums',done,total});}});
    }}
  latencySwitchPending(want=this.latencyNeed?.()||'interactive'){return !!(this.ctx&&this.ctx.state!=='closed'&&this.ctxLatencyHint&&(this.ctxLatencyHint!==want||want==='stable'&&this.widenBuffer)&&!this.playing&&!this.recordingTrackId&&!this.initPromise);}
  /** Switch the audio buffer mode ('interactive' | 'playback') while stopped. Never during a take. */
  async ensureLatency(want=this.latencyNeed?.()||'interactive'){
    if(!this.ctx||this.ctx.state==='closed'){this.wantedLatency=want;return false;}
    // Only contexts this engine created (known mode) are switched; injected/test contexts are left alone.
    const wider=want==='stable'&&this.widenBuffer;
    if(!this.ctxLatencyHint||this.ctxLatencyHint===want&&!wider||this.playing||this.recordingTrackId||this.initPromise)return false;
    // A buffer-mode change rebuilds DSP nodes, not the current song or the pending Play request.
    const transport={position:this.position,patternMode:this.patternMode,clipPreview:this.clipPreview,takePreview:this.takePreview,playRequest:this.playRequest};
    this.resetSession();Object.assign(this,transport);
    const old=this.ctx;this.ctx=null;this.graph=null;this.master=null;this.masterAnalyser=null;this.channels=new Map();
    await old.close().catch(()=>{});
    this.widenBuffer=false;this.wantedLatency=want;this.onContextRebuilt?.(want);
    return true;
  }
  async init() {
    if(this.initPromise)return this.initPromise;
    const pending=this.initialiseContext();this.initPromise=pending;
    try{return await pending;}finally{if(this.initPromise===pending)this.initPromise=null;}
  }
  async initialiseContext() {
    if(!this.ctx||this.ctx.state==='closed') {
      // Audio buffer like Pro Tools' H/W Buffer Size: small while recording/monitoring (latency), large for
      // playback and mixing (stability: no dropouts/crackles with many channels and plug-ins).
      const hint=this.wantedLatency||this.latencyNeed?.()||'interactive';this.wantedLatency=null;
      this.playbackBuffer??=PLAYBACK_BUFFER;this.ctx=new AudioContext({latencyHint:latencyHintFor(hint,this.playbackBuffer)});this.ctxLatencyHint=hint;this.dropoutsSeen=0;this.stableCuts=0;this.bindImpulses(this.ctx);
      // Playback engine output device (I/O Setup > Output), kept per browser like Pro Tools' Playback Engine.
      try{await this.restoreOutput(this.ctx);await prepareStudioContext(this.ctx);this.graph=this.buildGraph(this.ctx);}catch(error){await this.ctx.close().catch(()=>{});this.ctx=null;this.graph=null;throw error;}
      this.master=this.graph.master; this.masterAnalyser=this.graph.analyser; this.channels=this.graph.channels;
    }
    if(this.ctx.state==='suspended'||this.ctx.state==='interrupted') await this.ctx.resume();
    if(this.ctx.state!=='running')throw Error('Le moteur audio est suspendu. Vérifie la sortie puis relance la lecture.');
    this.sync(); return this.ctx;
  }
  async restoreOutput(ctx){
    const preferred=normalizeOutput(this.outputDevice?.()??savedOutput());
    try{if(preferred||activeOutput(ctx))await routeOutput(ctx,preferred);}
    catch(error){
      await routeOutput(ctx,'');
      this.onOutputStatus?.('Sortie choisie indisponible : sortie système utilisée. '+error.message);
    }
    return activeOutput(ctx);
  }
  get activeOutputDevice(){return this.ctx&&this.ctx.state!=='closed'?activeOutput(this.ctx):savedOutput();}
  async selectOutputDevice(id){
    if(this.recordingTrackId)throw Error('Termine la prise avant de changer de sortie.');
    if(this.outputSelection)throw Error('Changement de sortie déjà en cours.');
    this.outputSelection=true;
    try{
      const ctx=await this.init(),previous=activeOutput(ctx);
      try{await routeOutput(ctx,id);}
      catch(error){
        // Keep the last working route and preference if selection was refused.
        if(activeOutput(ctx)!==previous)try{await routeOutput(ctx,previous);}catch(recovery){noteIgnored(recovery,'audio · restore previous output');}
        throw error;
      }
      saveOutput(normalizeOutput(id));
      if(this.sessionPreviewContext&&this.sessionPreviewContext.state!=='closed')try{await this.restoreOutput(this.sessionPreviewContext);}catch(error){noteIgnored(error,'audio · preview output');}
      return this.activeOutputDevice;
    }finally{this.outputSelection=false;}
  }
  async refreshOutputDevice(){
    if(!this.ctx||this.ctx.state==='closed'||this.recordingTrackId||this.outputSelection||this.initPromise)return;
    try{await this.restoreOutput(this.ctx);}catch(error){this.onOutputStatus?.('Sortie audio indisponible : '+error.message);}
  }
  async testOutputDevice(){
    if(this.playing||this.recordingTrackId)throw Error('Arrête la lecture ou la prise avant le test.');
    const ctx=await this.init(),osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime+.02;
    osc.frequency.value=440;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.035,t+.04);gain.gain.setValueAtTime(.035,t+.3);gain.gain.linearRampToValueAtTime(0,t+.38);
    osc.connect(gain);gain.connect(ctx.destination);osc.onended=()=>{osc.disconnect();gain.disconnect();};osc.start(t);osc.stop(t+.4);
  }
  // AE.18: a track's pan stage. From DSP revision 7, or once a console color is chosen, it is the WAR Analog
  // Console strip (balance law for stereo signals, optional analog color); otherwise the StereoPannerNode.
  // Master-rack and insert-instance channels (no master) keep the plain panner: they never pan.
  wantsConsoleStrip(ctx,master){return !!(master&&ctx.audioWorklet&&usesConsoleStrip(DSP_REVISION,this.getProject().console));}
  panStage(ctx,tr,master){
    if(this.wantsConsoleStrip(ctx,master))try{return createConsoleStrip(ctx,{pan:tr.pan,revision:DSP_REVISION,settings:this.getProject().console});}catch(ignoredError){noteIgnored(ignoredError,'audio · cleanup')}
    return ctx.createStereoPanner();
  }
  disposeChannel(ch){
    disposeConsoleStrip(ch.pan);
    ch.compressor?.dispose();ch.pack?.dispose();disposeReverbStage(ch.auraAlgo);ch.auraAlgo=null;for(const child of ch.instanceChannels?.values()||[])this.disposeChannel(child);
    for(const stage of Object.values(ch.stages||{}))for(const node of [stage.input,stage.output])try{node.disconnect();}catch(ignoredError){noteIgnored(ignoredError,'audio · disconnect')}
    for(const send of ch.sendNodes?.values()||[])for(const node of [send.gain,send.delay])try{node.disconnect();}catch(ignoredError){noteIgnored(ignoredError,'audio · disconnect')}
    for(const node of Object.values(ch))if(node&&typeof node.disconnect==='function')try{node.disconnect();}catch(ignoredError){noteIgnored(ignoredError,'audio · disconnect')}
  }
  resetSession(){this.clearDirectMonitoring();this.stop();this.stopPreview();this.patternMode=null;this.clipPreview=null;this.takePreview=null;this.exoPatternCache?.clear();if(this.graph){for(const ch of this.channels.values())this.disposeChannel(ch);this.channels.clear();const master=this.graph.mastering;if(master?.press){master.pressInput.disconnect(master.press);master.press.dispose();master.press=null;}if(master?.peakProcessor){master.drive.disconnect(master.peakProcessor.input);master.peakProcessor.dispose();master.peakProcessor=null;}this.graph.routeSignature=null;}}
  voiceScope(ctx){const nodes=[],sources=[];let remaining=0;return {node(kind){const node=ctx[kind]();nodes.push(node);return node;},watch(source){if(sources.includes(source))return;sources.push(source);remaining++;source.addEventListener('ended',()=>{if(--remaining===0)for(const node of nodes)try{node.disconnect();}catch(ignoredError){noteIgnored(ignoredError,'audio · disconnect')}});}};}
  buildGraph(ctx,{captureId=null,preFader=false}={}) {
    // One engine: every session runs the current DSP (older sessions are upgraded when opened, project-upgrade.js).
    ctx.__dspRevision=DSP_REVISION;
    normaliseRouting(this.getProject());
    const master=ctx.createGain(), analyser=ctx.createAnalyser(),mastering=createMasterChain(ctx,master,{createEffect:(id,state)=>{const tr={id:'master'+id,type:'bus',volume:0,pan:0,clips:[],inserts:[id],effects:{[id]:state}},channel=this.makeChannel(ctx,tr,null),stage=channel.stages[id];stage.output.disconnect();return {...stage,channel,update:value=>{tr.effects[id]=value;this.syncEffects(channel,tr,ctx.currentTime);},dispose:()=>this.disposeChannel(channel)};}});
    master.gain.value=dbGain(this.masterVolume); analyser.fftSize=256;
    const monitor=ctx.createGain();syncMasterChain(mastering,this.getProject().mastering,ctx.currentTime,true);mastering.output.connect(analyser);if(!captureId){analyser.connect(monitor);monitor.connect(ctx.destination);}
    const channels=new Map();
    for(const tr of this.getProject().tracks) channels.set(tr.id,this.makeChannel(ctx,tr,master));
    const graph={master,analyser,monitor,channels,mastering,captureId,preFader};this.routeGraph(ctx,graph,true);return graph;
  }
  makeChannel(ctx,tr,master) {
    ensurePlugins(tr);
    const input=ctx.createGain(),filter=ctx.createBiquadFilter(),pan=this.panStage(ctx,tr,master),gain=ctx.createGain(),analyser=ctx.createAnalyser();
    const delay=ctx.createDelay(2),send=ctx.createGain(),feedback=ctx.createGain();
    const colorDry=ctx.createGain(),colorWet=ctx.createGain(),colorOut=ctx.createGain(),drive=ctx.createWaveShaper(),highpass=ctx.createBiquadFilter(),reverb=ctx.createConvolver(),space=ctx.createGain();
    const eqLow=ctx.createBiquadFilter(),eqMid=ctx.createBiquadFilter(),eqHigh=ctx.createBiquadFilter(),compressor=null,compressDry=ctx.createGain(),compressWet=ctx.createGain(),compressDelay=ctx.createDelay(.1),makeup=ctx.createGain();
    eqLow.type='lowshelf';eqLow.frequency.value=120;eqMid.type='peaking';eqMid.frequency.value=1500;eqMid.Q.value=.8;eqHigh.type='highshelf';eqHigh.frequency.value=8000;
    drive.oversample='2x';highpass.type='highpass';highpass.Q.value=butterQ(ctx,.5);
    // The impulse is loaded by syncEffects only while AURA is audible: an idle convolver costs nothing.
    filter.type='lowpass'; filter.frequency.value=tr.tone??18000; filter.Q.value=butterQ(ctx,.5);
    const compInput=ctx.createGain(),echoInput=ctx.createGain(),echoOutput=ctx.createGain(),auraInput=ctx.createGain(),auraOutput=ctx.createGain(),auraClassic=ctx.createGain();
    // Added controls (neutral defaults keep older projects identical): COLOR tone, ECHO tone, AURA pre-delay/tone.
    const colorTone=ctx.createBiquadFilter(),echoTone=ctx.createBiquadFilter(),auraPreDelay=ctx.createDelay(.25),auraTone=ctx.createBiquadFilter();
    for(const f of [colorTone,echoTone,auraTone]){f.type='lowpass';f.frequency.value=ctx.sampleRate/2;f.Q.value=butterQ(ctx,Math.SQRT1_2);}
    const pack=createPackProcessors(ctx,input,makeup,{detached:true,types:packTypes(tr)});
    const colorInput=ctx.createGain();colorInput.connect(drive);const colorCal=calibrationStage(ctx,kind=>ctx[kind](),drive,colorTone);colorTone.connect(colorWet);colorWet.connect(colorOut);if(dryAlignment(ctx,'2x')){const colorDryDelay=ctx.createDelay(.05);colorDryDelay.delayTime.value=dryAlignment(ctx,'2x');colorInput.connect(colorDryDelay);colorDryDelay.connect(colorDry);}else colorInput.connect(colorDry);colorDry.connect(colorOut);
    highpass.connect(filter);eqLow.connect(eqMid);eqMid.connect(eqHigh);
    compressWet.connect(makeup);compInput.connect(compressDelay);compressDelay.delayTime.value=dynamicsLatency(ctx.sampleRate);compressDelay.connect(compressDry);compressDry.connect(makeup);
    // Trim / VCA offset (Pro Tools gold fader): pan → trim → volume fader. Pre-fader sends tap `pan`, so they skip it like the fader.
    const trim=ctx.createGain();trim.gain.value=trackOffsetGain(this.getProject(),tr);pan.connect(trim);trim.connect(gain);input.gain.value=(tr.polarity===true?-1:1)*(master?instrumentTrimGain(tr.type,ctx.__dspRevision):1); // AE.04 instrument trim (revision 8). Ø: polarity at the channel input, before inserts and every send.
    gain.connect(analyser);
    const meterSplitter=master&&!(ctx instanceof OfflineAudioContext)?ctx.createChannelSplitter(2):null;
    const meterLeft=meterSplitter?ctx.createAnalyser():null,meterRight=meterSplitter?ctx.createAnalyser():null;
    if(meterSplitter){gain.connect(meterSplitter);meterLeft.fftSize=meterRight.fftSize=256;meterSplitter.connect(meterLeft,0);meterSplitter.connect(meterRight,1);}
    gain.gain.value=this.audible(tr)?dbGain(tr.volume):0; pan.pan.value=Math.max(-1,Math.min(1,tr.pan||0));
    echoInput.connect(echoOutput);echoInput.connect(send);send.connect(delay);delay.connect(echoTone);echoTone.connect(feedback);feedback.connect(delay);echoTone.connect(echoOutput);
    auraInput.connect(auraOutput);auraInput.connect(space);space.connect(auraPreDelay);auraPreDelay.connect(reverb);reverb.connect(auraClassic);auraClassic.connect(auraTone);auraTone.connect(auraOutput);
    delay.delayTime.value=60/this.getProject().bpm*(tr.effects?.echo?.division??.75); send.gain.value=tr.delay||0; feedback.gain.value=.3; analyser.fftSize=128;
    // GLUE external side-chain (Pro Tools Key Input): source → Key HPF → Key LPF → compressor input 1.
    const keyHP=ctx.createBiquadFilter(),keyLP=ctx.createBiquadFilter(),keyListen=ctx.createGain();keyHP.type='highpass';keyHP.frequency.value=0;keyHP.Q.value=butterQ(ctx,Math.SQRT1_2);keyLP.type='lowpass';keyLP.frequency.value=ctx.sampleRate/2;keyLP.Q.value=butterQ(ctx,Math.SQRT1_2);keyListen.gain.value=0;keyHP.connect(keyLP);keyLP.connect(keyListen);keyListen.connect(makeup);
    const ch={colorCal,keyHP,keyLP,keyListen,keySource:null,auraDecay:undefined,colorTone,echoTone,auraPreDelay,auraTone,reverb,auraClassic,auraAlgo:null,input,filter,pan,trim,gain,analyser,meterSplitter,meterLeft,meterRight,send,delay,feedback,drive,highpass,space,eqLow,eqMid,eqHigh,compressor,makeup,colorDry,colorWet,colorOut,compressDry,compressWet,compressDelay,pack,packSignature:packTypes(tr).join(','),instanceChannels:new Map(),sendNodes:new Map(),routeDelay:ctx.createDelay(1),stages:{...pack.modules,color:{input:colorInput,output:colorOut},sculpt:{input:highpass,output:filter},prism:{input:eqLow,output:eqHigh},glue:{input:compInput,output:makeup},echo:{input:echoInput,output:echoOutput},aura:{input:auraInput,output:auraOutput}}};this.syncEffects(ch,tr,ctx.currentTime,true);return ch;
  }
  impulse(ctx,decay=1.8) {
    // One cached impulse per context and decay (0.1 s steps). 1.8 s is the historical AURA tail.
    if(!this.impulses)this.impulses=new WeakMap();
    if(!this.impulses.has(ctx))this.impulses.set(ctx,new Map());
    const cache=this.impulses.get(ctx),key=Math.round(decay*10)/10;
    if(!cache.has(key)){const size=Math.floor(ctx.sampleRate*key),b=ctx.createBuffer(2,size,ctx.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c),noise=seededNoise(0x41555241+Math.round(key*10)*2+c);for(let i=0;i<size;i++)d[i]=noise()*Math.pow(1-i/size,3);}cache.set(key,b);}
    return cache.get(key);
  }
  setLowLatencyMonitoring(trackIds=[]){
    this.lowLatencyMonitoring=new Set(trackIds);
    if(!this.ctx||!this.graph)return;const now=this.ctx.currentTime;
    for(const tr of this.getProject().tracks){const ch=this.graph.channels.get(tr.id);if(ch)this.syncEffects(ch,tr,now);}
  }
  directMonitorTarget(trackId){
    this.directMonitor??=createDirectMonitor(this.ctx,this.graph.monitor,this.getProject);
    return this.directMonitor.target(trackId);
  }
  clearDirectMonitoring(){this.directMonitor?.dispose();this.directMonitor=null;}
  syncEffects(ch,tr,now,initial=false) {
    ensurePlugins(tr);const e=this.lowLatencyMonitoring?.has(tr.id)?lowLatencyEffects(tr,ch.input.context.sampleRate):tr.effects,set=(param,value)=>initial?param.setValueAtTime(value,now):param.setTargetAtTime(value,now,.02);
    set(ch.filter.frequency,e.sculpt.enabled?e.sculpt.cutoff:20000);
    set(ch.highpass.frequency,e.sculpt.enabled?e.sculpt.highpass:20);
    set(ch.send.gain,e.echo.enabled?e.echo.mix:0);
    set(ch.feedback.gain,e.echo.feedback);
    set(ch.space.gain,e.aura.enabled?e.aura.mix:0);
    if(ch.colorTone){
     // A lowpass at Nyquist is an exact unity filter: the default (20 kHz) is a true bypass.
     const toneHz=v=>v>=19950?ch.input.context.sampleRate/2:v;
     set(ch.colorTone.frequency,toneHz(e.color.enabled?e.color.tone:20000));
     set(ch.filter.Q,e.sculpt.enabled?e.sculpt.resonance:.5);set(ch.highpass.Q,e.sculpt.enabled?Math.min(e.sculpt.resonance,8):.5);
     set(ch.echoTone.frequency,toneHz(e.echo.tone));
     set(ch.auraPreDelay.delayTime,(e.aura.preDelay||0)/1000);set(ch.auraTone.frequency,toneHz(e.aura.tone));
    }
    // CPU: every channel owns a convolution reverb. With AURA off its output was only muted, yet the browser
    // still convolved every track with a 1.8 s stereo impulse (21 channels in a vocal demo = audio dropouts,
    // heard as crackles). Load the impulse only while the reverb is audible; release it after the wet fade.
    // AE.12 type: 0 Classique (the convolver, unchanged); another type runs the algorithmic reverb instead.
    const auraType=Math.round(e.aura.type??0);
    if(auraType>0&&!ch.auraAlgo){ch.auraAlgo=createReverbStage(ch.input.context);if(ch.auraAlgo){ch.auraPreDelay.connect(ch.auraAlgo.worklet);ch.auraAlgo.trim.connect(ch.auraTone);}}
    const algoType=syncAlgoReverb(ch.auraAlgo,'aura',auraType,e.aura.decay??1.8,ch.input.context.currentTime);
    ch.auraClassic.gain.setValueAtTime(algoType>0?0:1,ch.input.context.currentTime);
    const auraOn=e.aura.enabled&&e.aura.mix>0&&algoType===0;
    if(auraOn){
     clearTimeout(ch.auraRelease);ch.auraRelease=0;
     const decay=Math.round(Math.min(6,Math.max(.4,e.aura.decay??1.8))*10)/10;
     if(ch.auraDecay!==decay){ch.auraDecay=decay;ch.reverb.buffer=this.impulse(ch.input.context,decay);}
    }else if(ch.auraDecay!==undefined&&!ch.auraRelease){
     const release=()=>{ch.auraRelease=0;if(!(tr.effects?.aura?.enabled&&tr.effects.aura.mix>0&&Math.round(tr.effects.aura.type??0)===0)){ch.reverb.buffer=null;ch.auraDecay=undefined;}};
     // Offline renders have no wall clock to wait on: the wet gain is already 0, release at once.
     if(initial||typeof setTimeout!=='function')release();else ch.auraRelease=setTimeout(release,400);
    }
    for(const [node,key] of [[ch.eqLow,'low'],[ch.eqMid,'mid'],[ch.eqHigh,'high']])set(node.gain,e.prism.enabled?e.prism[key]:0);
    set(ch.eqLow.frequency,e.prism.lowFreq);set(ch.eqMid.frequency,e.prism.midFreq);set(ch.eqHigh.frequency,e.prism.highFreq);set(ch.eqMid.Q,e.prism.q);
    set(ch.colorWet.gain,e.color.enabled?e.color.mix:1);set(ch.colorDry.gain,e.color.enabled?1-e.color.mix:0);set(ch.colorOut.gain,dbGain(e.color.enabled?e.color.output:0));
    const needsCompressor=tr.inserts.includes('glue'),newCompressor=needsCompressor&&!ch.compressor;
    if(newCompressor){ch.compressor=createCompressor(ch.input.context,null,{keyed:!!ch.keySource});ch.stages.glue.input.connect(ch.compressor);ch.compressor.connect(ch.compressWet);if(ch.keySource)ch.keyLP.connect(ch.compressor,0,1);}
    if(!needsCompressor&&ch.compressor){ch.stages.glue.input.disconnect(ch.compressor);ch.compressor.dispose();ch.compressor=null;}
    // Key Listen: hear only the filtered key signal (setup aid, like Pro Tools Side-Chain Listen).
    const listen=!!(e.glue.enabled&&e.glue.keyExternal&&e.glue.keySource&&e.glue.keyListen);
    set(ch.compressWet.gain,listen?0:e.glue.enabled?e.glue.mix:1);set(ch.compressDry.gain,listen?0:e.glue.enabled?1-e.glue.mix:0);
    if(ch.keyHP){set(ch.keyListen.gain,listen?1:0);set(ch.keyHP.frequency,(e.glue.keyHpf??20)<=20?0:e.glue.keyHpf);set(ch.keyLP.frequency,(e.glue.keyLpf??20000)>=19950?ch.input.context.sampleRate/2:e.glue.keyLpf);}
    if(ch.compressor){const setComp=(param,value)=>initial||newCompressor?param.setValueAtTime(value,now):param.setTargetAtTime(value,now,.02);
      setComp(ch.compressor.knee,e.glue.knee);setComp(ch.compressor.threshold,e.glue.threshold);setComp(ch.compressor.ratio,e.glue.ratio);setComp(ch.compressor.attack,e.glue.attack/1000);setComp(ch.compressor.release,e.glue.release/1000);/* AE.08 character: a switch, never glided through the other models. */ch.compressor.model.setValueAtTime(Math.round(e.glue.character??0),ch.input.context.currentTime);}
    set(ch.makeup.gain,dbGain(e.glue.enabled?e.glue.makeup:0));
    const types=packTypes(tr),packSignature=types.join(',');
    if(ch.packSignature!==packSignature){for(const id of Object.keys(ch.pack.modules))delete ch.stages[id];ch.pack.dispose();ch.pack=createPackProcessors(ch.input.context,ch.input,ch.makeup,{detached:true,types});Object.assign(ch.stages,ch.pack.modules);ch.packSignature=packSignature;ch.routeSignature=null;}
    for(const [id,child] of ch.instanceChannels)if(!tr.inserts.includes(id)){this.disposeChannel(child);ch.instanceChannels.delete(id);delete ch.stages[id];ch.routeSignature=null;}
    ch.pack.inputChannels=tr.exoInputChannels||(tr.type==='bus'||tr.type==='exo'||ACOUSTIC_INSTRUMENTS[tr.type]||instrumentTrackIsStereo(tr,ch.input.context.__dspRevision)||tr.id===this.recordingTrackId&&this.getProject().audioSetup?.channel==='stereo'||tr.clips?.some(c=>c.audioId&&this.getAssets().get(c.audioId)?.buffer.numberOfChannels>1)?2:1);ch.pack.inputChannelsByType=exoChannelMap(tr,ch.pack.inputChannels);
    syncPackProcessors(ch.pack,e,this.getProject().bpm,now,initial,{key:this.getProject().pianoKey??9,scale:this.getProject().pianoScale||'minor'});
    for(const id of tr.inserts.filter(id=>id&&id.includes('__'))){const type=effectType(id);let child=ch.instanceChannels.get(id);const sub={...tr,id:tr.id+'_'+id,exoInputChannels:ch.pack.inputChannelsByType[id]||ch.pack.inputChannels,inserts:[type],effects:{...pluginDefaults(tr.type).effects,[type]:e[id]},sends:[],automation:{mode:'off',curves:{}}};
      if(!child){child=this.makeChannel(ch.input.context,sub,null);child.stages[type].output.disconnect();ch.instanceChannels.set(id,child);ch.stages[id]=child.stages[type];}else this.syncEffects(child,sub,now,initial);
    }
    const order=tr.inserts.filter(id=>id&&e[id].enabled),signature=order.join(',');
    const live=typeof OfflineAudioContext==='undefined'||!(ch.input.context instanceof OfflineAudioContext),matched=live?order.filter(id=>this.levelMatch?.has(tr.id+'\u0000'+id)):[],routeKey=signature+'|'+matched.join(',');
    if(ch.routeSignature!==routeKey){ch.input.disconnect();for(const stage of Object.values(ch.stages))stage.output.disconnect();for(const m of ch.levelMatchNodes?.values()||[]){m.gain.disconnect();}let last=ch.input;for(const id of order){const stage=ch.stages[id];last.connect(stage.input);if(matched.includes(id)){const m=this.levelMatchNode(ch,id);last.connect(m.pre);stage.output.connect(m.post);stage.output.connect(m.gain);last=m.gain;}else last=stage.output;}
      for(const [id,m] of ch.levelMatchNodes||[])if(!matched.includes(id)){try{m.pre.disconnect();m.post.disconnect();}catch(ignoredError){noteIgnored(ignoredError,'audio · disconnect')}ch.levelMatchNodes.delete(id);}
      last.connect(ch.pan);ch.effectsOutput=last;ch.routeSignature=routeKey;}
    const drive=e.color.enabled?e.color.drive:0;
    // Since DSP revision 4 an enabled COLOR keeps a (linear) curve at drive 0, so its oversampling delay,
    // declared to the delay compensation and applied to its dry path, never comes and goes.
    const linearColor=e.color.enabled&&oversamplingCompensated(ch.input.context),driveKey=drive+(linearColor?'|linear':'');
    if(ch.driveValue!==driveKey){ch.driveValue=driveKey;if(drive<.01)ch.drive.curve=linearColor?new Float32Array([-1,0,1]):null;else{const curve=new Float32Array(2048),k=1+drive*12,norm=Math.tanh(k);for(let i=0;i<curve.length;i++){const x=i*2/(curve.length-1)-1;curve[i]=Math.tanh(x*k)/norm;}ch.drive.curve=curve;}if(ch.colorCal){const cal=calibrationGain(ch.drive.curve);if(initial)ch.colorCal.gain.setValueAtTime(cal,now);else ch.colorCal.gain.setTargetAtTime(cal,now,.01);}}
  }
  // Écoute à niveau égal (A/B honnête) : derrière un insert, un gain suit la différence de niveau
  // entre l'entrée et la sortie de l'effet pour que l'on compare le son et non le volume.
  // Réglage d'écoute seulement : rien n'est enregistré dans le projet ni appliqué à l'export.
  levelMatchNode(ch,id){ch.levelMatchNodes??=new Map();let m=ch.levelMatchNodes.get(id);if(m)return m;const ctx=ch.input.context,analyser=()=>{const a=ctx.createAnalyser();a.fftSize=2048;a.smoothingTimeConstant=0;return a;};
    m={pre:analyser(),post:analyser(),gain:ctx.createGain(),db:0,buffer:new Float32Array(2048)};ch.levelMatchNodes.set(id,m);return m;}
  setLevelMatch(trackId,insertId,on){this.levelMatch??=new Set();const key=trackId+'\u0000'+insertId;if(on)this.levelMatch.add(key);else this.levelMatch.delete(key);
    const ch=this.channels?.get(trackId),tr=this.getProject().tracks.find(t=>t.id===trackId);if(ch&&tr&&this.ctx){ch.routeSignature=null;this.syncEffects(ch,tr,this.ctx.currentTime);}
    clearInterval(this.levelMatchTimer);this.levelMatchTimer=this.levelMatch.size?setInterval(()=>this.updateLevelMatch(),100):null;return this.levelMatchState(trackId,insertId);}
  levelMatchState(trackId,insertId){const on=!!this.levelMatch?.has(trackId+'\u0000'+insertId),m=this.channels?.get(trackId)?.levelMatchNodes?.get(insertId);return {on,db:on&&m?m.db:0};}
  updateLevelMatch(){const rms=(a,b)=>{a.getFloatTimeDomainData(b);let s=0;for(const v of b)s+=v*v;return Math.sqrt(s/b.length);};
    for(const ch of this.channels?.values()||[])for(const m of ch.levelMatchNodes?.values()||[]){const pre=rms(m.pre,m.buffer),post=rms(m.post,m.buffer);
      if(pre<1e-3||post<1e-5)continue; // silence : on garde la compensation actuelle
      const want=Math.max(-24,Math.min(24,20*Math.log10(pre/post)));m.db+=(want-m.db)*.15;m.gain.gain.setTargetAtTime(10**(m.db/20),m.gain.context.currentTime,.08);}}
  audible(tr) {return !tr.mute&&audibleIds(this.getProject().tracks).has(tr.id);}
  routeGraph(ctx,graph,initial=false){
    const p=this.getProject(),delays=compensationDelays(p.tracks,ctx.sampleRate,DSP_REVISION),signature=JSON.stringify(p.tracks.map(t=>[t.id,t.output,(t.sends||[]).map(s=>[s.id,s.target,s.pre])]).sort((a,b)=>a[0].localeCompare(b[0])));
    for(const tr of p.tracks){const ch=graph.channels.get(tr.id);if(!ch)continue;
      const required=p.delayCompensation===false?0:delays.get(tr.id)||0;
      if(required>ch.routeDelay.delayTime.maxValue){ch.analyser.disconnect();ch.routeDelay.disconnect();ch.routeDelay=ctx.createDelay(required+.001);graph.routeSignature=null;}
      if((tr.sends||[]).some(s=>(delays.get(tr.id+':send:'+s.id)||0)>(ch.sendNodes.get(s.id)?.delay.delayTime.maxValue??Infinity)))graph.routeSignature=null;
      if(graph.routeSignature!==signature){ch.analyser.disconnect();ch.routeDelay.disconnect();for(const n of ch.sendNodes.values()){n.source.disconnect(n.gain);n.gain.disconnect();n.delay.disconnect();}ch.sendNodes.clear();
        const captured=graph.captureId===tr.id,dest=captured?ctx.destination:graph.channels.get(tr.output)?.input||graph.master;if(captured&&graph.preFader)ch.effectsOutput.connect(ctx.destination);else{ch.analyser.connect(ch.routeDelay);ch.routeDelay.connect(dest);}
        for(const send of tr.sends||[]){const target=graph.channels.get(send.target);if(!target)continue;const gain=ctx.createGain(),delay=ctx.createDelay(Math.max(1,(delays.get(tr.id+':send:'+send.id)||0)+.001)),source=send.pre?ch.pan:ch.gain;source.connect(gain);gain.connect(delay);delay.connect(target.input);ch.sendNodes.set(send.id,{gain,delay,source});}
      }
      ch.routeDelay.delayTime.setValueAtTime(required,ctx.currentTime);
      for(const send of tr.sends||[]){const n=ch.sendNodes.get(send.id);if(n){n.delay.delayTime.setValueAtTime(p.delayCompensation===false?0:delays.get(tr.id+':send:'+send.id)||0,ctx.currentTime);n.gain.gain.setValueAtTime(send.enabled&&(!send.pre||this.audible(tr))?dbGain(send.level):0,ctx.currentTime);}}
    }graph.routeSignature=signature;
    // Key inputs: post-fader signal of the chosen track. A source that already receives this
    // track's output (feedback loop) is refused, as Pro Tools refuses a key that feeds itself.
    for(const tr of p.tracks){const ch=graph.channels.get(tr.id);if(!ch?.keyHP)continue;const g=tr.effects?.glue,id=g?.enabled&&g.keyExternal&&tr.inserts?.includes('glue')?g.keySource:null;
      const source=id&&id!==tr.id&&!reaches(p.tracks,tr.id,id)?graph.channels.get(id):null;
      // The key path is only wired while a source exists: an idle filter still emits a silent channel,
      // which the detector would read as a muted key.
      if(ch.keySource!==source){if(ch.keySource){try{ch.keySource.gain.disconnect(ch.keyHP);}catch(ignoredError){noteIgnored(ignoredError,'audio · disconnect')}try{ch.keyLP.disconnect(ch.compressor);}catch(ignoredError){noteIgnored(ignoredError,'audio · disconnect')}}
        // Swap to the two-input (keyed) compressor only while a key exists; back to the plain one without.
        if(ch.compressor&&ch.compressor.keyed!==!!source){const old=ch.compressor;try{ch.stages.glue.input.disconnect(old);}catch(ignoredError){noteIgnored(ignoredError,'audio · disconnect')}old.dispose();ch.compressor=createCompressor(ch.input.context,null,{keyed:!!source});ch.stages.glue.input.connect(ch.compressor);ch.compressor.connect(ch.compressWet);ch.keySource=source;this.syncEffects(ch,tr,ch.input.context.currentTime,true);}
        if(source){source.gain.connect(ch.keyHP);if(ch.compressor)ch.keyLP.connect(ch.compressor,0,1);}ch.keySource=source;}}
  }
  // Touch / Latch / Write: while the hand is on a control, its curve stops driving the parameter.
  holdAutomation(trackId,key,on){
    this.automationHolds??=new Set();const id=holdKey(trackId,key);
    if(on){if(this.automationHolds.has(id))return;this.automationHolds.add(id);}else if(!this.automationHolds.delete(id))return;
    const tr=this.getProject().tracks.find(t=>t.id===trackId),ch=this.channels?.get(trackId);
    if(on&&tr&&ch&&this.ctx){const def=bindings(ch,tr,EFFECTS).get(key);for(const target of def?.targets||[]){target.param.cancelScheduledValues(this.ctx.currentTime);target.param.setValueAtTime(target.param.value,this.ctx.currentTime);}}
    if(this.playing&&this.graph)this.scheduleAutomation(this.ctx,this.graph,this.getPosition()/16,this.getProject().bars,this.ctx.currentTime);
  }
  releaseAllAutomationHolds(){if(!this.automationHolds?.size)return;this.automationHolds.clear();if(this.playing&&this.graph)this.scheduleAutomation(this.ctx,this.graph,this.getPosition()/16,this.getProject().bars,this.ctx.currentTime);}
  clearAutomation(graph,now){for(const ch of graph.channels.values())for(const param of ch.automatedParams||[])param.cancelScheduledValues(now);}
  scheduleAutomation(ctx,graph,startBar,endBar,when){
    for(const tr of this.getProject().tracks){const ch=graph.channels.get(tr.id);if(!ch||!READS_CURVES.has(tr.automation?.mode))continue;const defs=bindings(ch,tr,EFFECTS);ch.automatedParams=new Set();
      for(const [key,points] of Object.entries(tr.automation.curves||{})){const def=defs.get(key);if(!def||!points.length||key==='volume'&&!this.audible(tr))continue;if(this.automationHolds?.has(holdKey(tr.id,key)))continue;for(const target of def.targets){ch.automatedParams.add(target.param);automateParam(target.param,points,{startBar,endBar,when,secondsPerBar:this.stepDuration*16,map:key.startsWith('send:')&&!this.audible(tr)?()=>0:target.map,exponential:target.exponential,stepped:target.stepped});}}
    }
  }
  sync() {
    if(!this.ctx)return;
    const now=this.ctx.currentTime;this.clearAutomation(this.graph,now);normaliseRouting(this.getProject());
    // DSP revision (filter-q.js): channels built from now on follow the open session; the master balance
    // low-cut, built once per context, is updated in place when another session is opened.
    const rev=DSP_REVISION;
    const active=new Set(this.getProject().tracks.map(track=>track.id));for(const [id,channel] of this.channels)if(!active.has(id)){this.disposeChannel(channel);this.channels.delete(id);this.graph.routeSignature=null;}
    for(const tr of this.getProject().tracks) {
      if(!this.channels.has(tr.id))this.channels.set(tr.id,this.makeChannel(this.ctx,tr,this.master));
      const ch=this.channels.get(tr.id);
      if(ch.pan.consoleStrip){syncConsoleStrip(ch.pan,this.getProject().console,now);ch.pan.parameters.get('law').setValueAtTime(consoleLaw(rev),now);}
      ch.gain.gain.setTargetAtTime(this.audible(tr)?dbGain(tr.volume):0,now,.015);
      ch.trim?.gain.setTargetAtTime(trackOffsetGain(this.getProject(),tr),now,.015);
      ch.input.gain.setTargetAtTime((tr.polarity===true?-1:1)*instrumentTrimGain(tr.type,rev),now,.005);
      ch.pan.pan.setTargetAtTime(Math.max(-1,Math.min(1,tr.pan||0)),now,.015);this.syncEffects(ch,tr,now);ch.delay.delayTime.setTargetAtTime(Math.min(2,60/this.getProject().bpm*(tr.effects?.echo?.division??.75)),now,.02);
    }
    this.routeGraph(this.ctx,this.graph);
    if(this.playing)this.scheduleAutomation(this.ctx,this.graph,this.getPosition()/16,this.getProject().bars,Math.max(now,this.playStartAt||now));
    this.master.gain.setTargetAtTime(dbGain(this.masterVolume),now,.01);
    syncMasterChain(this.graph.mastering,this.getProject().mastering,now);
    this.directMonitor?.sync();
  }
  getPlaybackProject(){const p=this.getProject();if(this.takePreview?.project)return this.takePreview.project;if(this.takePreview)return {...p,tracks:p.tracks.map(t=>t.id===this.takePreview.trackId?{...t,clips:this.takePreview.clips}:t)};if(this.patternMode)return patternPlaybackProject(p,this.patternMode);if(this.clipPreview){const {trackId,clip}=this.clipPreview;return {...p,bars:(clip.patternSteps||32)/16,tracks:p.tracks.map(t=>({...t,clips:t.id===trackId?[{...clip,start:0,length:(clip.patternSteps||32)/16}]:[]}))};}return p;}
  // Tempo map (tempo-map.js): song playback follows it; pattern and clip previews keep the base tempo.
  // While playing, the scheduler re-anchors startTime at every tempo change, so step time stays startTime + step * stepDuration.
  tempoMapActive(){return hasTempoMap(this.getProject())&&!this.patternMode&&!this.clipPreview;}
  get stepDuration() {const p=this.getProject();if(this.forcedBpm)return 60/this.forcedBpm/4;if(!this.tempoMapActive())return 60/p.bpm/4;return 60/(this.playing&&this.liveBpm?this.liveBpm:tempoAtStep(p,this.position))/4;}
  // Seconds between two song steps; `plain` is the constant-tempo product used when there is no tempo map.
  stepSpan(from,to,plain){return this.tempoMapActive()?spanSeconds(this.getProject(),from,to):plain;}
  // The anchor that is audible now: a tempo change is scheduled slightly ahead of the playhead.
  tempoAnchor(now){const list=this.tempoAnchors;if(!list?.length)return null;let a=list[0];for(const x of list){if(x.at<=now)a=x;else break;}return a;}
  getPosition() {
    if(!this.playing||!this.ctx)return this.position;
    if(this.ctx.currentTime<this.playStartAt)return this.position;
    const anchor=this.tempoAnchor(this.ctx.currentTime),raw=anchor?(this.ctx.currentTime-anchor.startTime)/(15/anchor.bpm):(this.ctx.currentTime-this.startTime)/this.stepDuration;
    const total=this.getPlaybackProject().bars*16;
    return this.loop?loopPosition(raw,this.playbackLoopBounds()):Math.max(0,Math.min(raw,total));
  }
  playbackLoopBounds(){const p=this.getPlaybackProject();return loopBounds(this.takePreview?.range||(this.patternMode||this.clipPreview||this.takePreview?null:p.loopRange),p.bars);}
  async play({startAt}={}) {
    this.stopPreview();this.stopReference();
    const request=this.playRequest=(this.playRequest||0)+1;if(!this.recordingTrackId&&this.latencySwitchPending())await this.ensureLatency();await this.init(); if(request!==this.playRequest||this.playing)return;await this.prepareInstruments(this.ctx,this.getPlaybackProject());if(request!==this.playRequest)return;
    if(this.loop&&!this.recordingTrackId){const b=this.playbackLoopBounds();if(this.position<b.start||this.position>=b.end)this.position=b.start;}
    const when=startAt??this.ctx.currentTime+.06;
    if(!Number.isFinite(when)||when<this.ctx.currentTime+.02)throw Error('Le départ audio prévu est dépassé. Relance la prise.');
    this.tempoAnchors=null;this.liveBpm=this.tempoMapActive()?tempoAtStep(this.getProject(),this.position):null;
    this.playStartAt=when;this.startTime=when-this.position*this.stepDuration;this.applyTransportOrigin(this.graph,this.startTime,this.ctx);
    if(this.liveBpm)this.tempoAnchors=[{at:-Infinity,startTime:this.startTime,bpm:this.liveBpm}];
    this.scheduledStep=Math.ceil(this.position); this.playing=true;
    if(!this.patternMode&&!this.clipPreview)this.schedulePartialAudio(this.position);this.scheduleAutomation(this.ctx,this.graph,this.position/16,this.takePreview?.range?.end??this.getProject().bars,when);
    try{this.scheduler();if(this.playing)this.timer=setInterval(()=>{try{this.scheduler();}catch(error){this.pause();this.onError?.(error);}},25);}catch(error){this.pause();throw error;}
  }
  pause() {this.stopLiveNotes();this.stopPreview();this.stopReference();this.playRequest=(this.playRequest||0)+1;if(this.playing){this.position=this.getPosition();const cuts=this.checkDropouts();if(cuts>1||(cuts===1&&this.widenBuffer))this.onDropouts?.({cuts,buffer:this.ctx.baseLatency,widened:!!this.widenBuffer});}this.playing=false;clearInterval(this.timer);this.killVoices();if(this.ctx&&this.graph)this.clearAutomation(this.graph,this.ctx.currentTime);}
  stop() {this.pause();this.position=0;}
  seek(step) {const was=this.playing;this.pause();this.position=clamp(step,0,this.getPlaybackProject().bars*16-1);if(was)this.play();}
  killVoices() {
    for(const src of this.voices){
      const voice=this.clipEnvelopes.get(src);
      if(voice&&voice.start<voice.ctx.currentTime&&voice.end>voice.ctx.currentTime){
        try{releaseClip(src,voice,voice.ctx.currentTime+CLIP_EDGE_SECONDS);continue;}
        catch(error){noteIgnored(error,'audio · release clip');}
      }
      try{src.stop();}catch(error){noteIgnored(error,'audio · stop');}
    }
    this.voices.clear();this.audioLevels.clear();
  }
  setClipGain(id,gainDb){for(const node of this.audioLevels.get(id)||[])node.gain.setTargetAtTime(dbGain(clampClipGain(gainDb)),this.ctx.currentTime,.01);}
  remember(src) {this.voices.add(src);src.addEventListener('ended',()=>{this.voices.delete(src);this.previewVoices?.delete(src);});}
  playReference(buffer,{offset=0,gainDb=0}={}){this.pause();if(!this.ctx||offset>=buffer.duration)return;this.graph.monitor.gain.setValueAtTime(0,this.ctx.currentTime);const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();source.buffer=buffer;gain.gain.value=dbGain(gainDb);source.connect(gain);gain.connect(this.ctx.destination);this.referenceSource=source;this.referenceGain=gain;source.onended=()=>this.stopReference();source.start(0,Math.max(0,offset));}
  stopReference(){const source=this.referenceSource;this.referenceSource=null;if(source){source.onended=null;try{source.stop();source.disconnect();this.referenceGain.disconnect();}catch(ignoredError){noteIgnored(ignoredError,'audio · disconnect')}}if(this.graph?.monitor)this.graph.monitor.gain.setValueAtTime(1,this.ctx.currentTime);}
  schedulePartialAudio(position) {
    const stepSec=this.stepDuration;
    for(const tr of this.getPlaybackProject().tracks)for(const clip of tr.clips) {
      if(clip.muted||tr.id===this.recordingTrackId)continue;
      const clipStep=clip.start*16;
      if(clip.audioId&&clipStep>=position&&clipStep<Math.ceil(position)){
        const asset=this.getAssets().get(clip.audioId);if(asset){const v=this.clipVoice(tr,clip,asset);const total=this.stepSpan(clipStep,(clip.start+clip.length)*16,clip.length*16*stepSec);this.audioVoice(this.ctx,this.channels.get(tr.id).input,v.buffer,this.startTime+clipStep*stepSec,v.offset(clip.sourceOffset||0,0),total,true,clip.gainDb,clip.id,{...clip,total,elapsed:0,rate:v.rate});}
      }
      if(clip.audioId&&position>clip.start*16&&position<(clip.start+clip.length)*16) {
        const asset=this.getAssets().get(clip.audioId); if(!asset)continue;
        const v=this.clipVoice(tr,clip,asset);const end=(clip.start+clip.length)*16;this.audioVoice(this.ctx,this.channels.get(tr.id).input,v.buffer,this.startTime+position*stepSec,v.offset(clip.sourceOffset||0,this.stepSpan(clip.start*16,position,(position-clip.start*16)*stepSec)),this.stepSpan(position,end,(end-position)*stepSec),true,clip.gainDb,clip.id,{...clip,total:this.stepSpan(clip.start*16,end,clip.length*16*stepSec),elapsed:Math.max(0,this.stepSpan(clip.start*16,position,(position/16-clip.start)*16*stepSec)),rate:v.rate});
      }
    }
  }
  // How far ahead notes and clips are scheduled. The scheduler runs on the main thread: when the page is busy
  // (mixer, meters, plugin windows) for longer than this, the notes due in that time are skipped and the sound
  // cuts. Playback gets a wide margin (0.45 s, like a DAW's playback buffer); recording, live input monitoring
  // and record-armed tracks keep the short one so what is played and heard stays tight.
  // Cuts the browser itself counted on the output (Chrome: AudioContext.playbackStats). They cannot be repaired
  // while playing: the next Play uses a wider buffer.
  checkDropouts(){
    const events=this.ctx?.playbackStats?.underrunEvents;if(!Number.isFinite(events))return 0;
    const previous=this.dropoutsSeen||0;
    this.dropoutsSeen=events;
    const fresh=events<previous?events:events-previous;
    if(fresh<=0)return 0;
    // Two separate plays with one underrun each also indicate unstable playback.
    if(this.ctxLatencyHint==='stable')this.stableCuts=(this.stableCuts||0)+fresh;
    if(this.ctxLatencyHint==='stable'&&this.playbackBuffer<PLAYBACK_BUFFER_MAX&&this.stableCuts>1){this.playbackBuffer=PLAYBACK_BUFFER_MAX;this.widenBuffer=true;}
    return fresh;
  }
  // What is heard now: the clock runs ahead of the loudspeakers by the output latency.
  getHeardPosition(){
    const position=this.getPosition();if(!this.playing||this.recordingTrackId)return position;
    const delay=this.ctx?.outputLatency||this.ctx?.baseLatency||0,back=delay/this.stepDuration;
    if(this.loop){const b=this.playbackLoopBounds();if(position-back<b.start&&position>=b.start)return position;}
    return Math.max(0,position-back);
  }
  scheduleAhead(){return this.recordingTrackId||this.latencyNeed?.()==='interactive'?SCHEDULE_AHEAD_LIVE:SCHEDULE_AHEAD_PLAYBACK;}
  scheduler() {
    if(!this.playing)return;
    let p=this.getPlaybackProject(),sd=this.stepDuration;
    if(this.midiRecordingExtend){this.midiRecordingExtend(Math.max(this.scheduledStep,(this.ctx.currentTime-this.startTime)/sd));p=this.getPlaybackProject();}
    if(this.recordingTrackId&&!Number.isFinite(this.recordingEndStep)&&this.ctx.currentTime>=(this.playStartAt??-Infinity)){const bars=recordingHorizon(p.bars,Math.max(this.scheduledStep,(this.ctx.currentTime-this.startTime)/sd));if(bars>p.bars){p.bars=bars;this.onRecordingExtend?.(bars);}}
    const total=this.recordingTrackId&&Number.isFinite(this.recordingEndStep)?Math.min(p.bars*16,this.recordingEndStep):p.bars*16;
    // Never fire missed note-on events immediately: a main-thread stall can
    // otherwise pile up drums and synth transients into one audible crackle.
    const now=this.ctx.currentTime,audible=this.tempoAnchor(now),current=audible?(now-audible.startTime)/(15/audible.bpm):(now-this.startTime)/sd;
    if(current-this.scheduledStep>2){
      const overdue=(current-this.scheduledStep)*sd,hardRecovery=overdue>1;
      this.audioUnderruns=(this.audioUnderruns||0)+1;
      this.onAudioUnderrun?.({overdueSeconds:overdue,hardRecovery,count:this.audioUnderruns});
      // A small timer delay must not cut off notes and recorded clips still
      // sustaining. Only a genuine background-tab gap needs a full resync.
      if(hardRecovery&&!this.recordingTrackId&&!this.midiRecordingExtend)this.killVoices();
      this.scheduledStep=Math.max(0,Math.ceil(current));
      if(hardRecovery&&!this.recordingTrackId&&!this.midiRecordingExtend&&!this.patternMode&&!this.clipPreview&&(this.loop||current<total)){
        // Song mode without a loop also needs to restart an audio clip that crossed the gap.
        const local=this.loop?loopPosition(Math.max(0,current),this.playbackLoopBounds()):Math.max(0,current);
        const resumeAt=now+.03;
        if(this.liveBpm){this.liveBpm=tempoAtStep(this.getProject(),local);sd=15/this.liveBpm;}
        this.startTime=resumeAt-local*sd;this.scheduledStep=Math.ceil(local);this.applyTransportOrigin(this.graph,this.startTime,this.ctx);
        if(this.liveBpm)this.tempoAnchors=[{at:-Infinity,startTime:this.startTime,bpm:this.liveBpm}];
        this.schedulePartialAudio(local);
        this.scheduleAutomation(this.ctx,this.graph,local/16,p.bars,resumeAt);
      }
    }
    const earliest=now+.004;
    while(this.startTime+this.scheduledStep*sd<now+this.scheduleAhead()) {
      // Everything is scheduled: stop the transport only when the audio clock reaches the end, so the last
      // notes planned ahead (up to the playback margin) still sound.
      if(!this.loop&&this.scheduledStep>=total){if(this.recordingTrackId&&this.ctx.currentTime<this.playStartAt||now<this.startTime+total*sd)return;this.pause();this.position=0;this.onEnded?.();return;}
      const bounds=this.playbackLoopBounds(),local=this.loop?loopPosition(this.scheduledStep,bounds):this.scheduledStep;
      // Tempo change on this step: keep its audio time and re-anchor the transport on the new tempo.
      if(this.liveBpm){const want=tempoAtStep(this.getProject(),local);if(want!==this.liveBpm){const at=this.startTime+this.scheduledStep*sd;this.liveBpm=want;sd=15/want;this.startTime=at-this.scheduledStep*sd;(this.tempoAnchors??=[]).push({at,startTime:this.startTime,bpm:want});if(this.tempoAnchors.length>24)this.tempoAnchors.splice(0,this.tempoAnchors.length-24);this.applyTransportOrigin(this.graph,this.startTime,this.ctx);this.scheduleAutomation(this.ctx,this.graph,local/16,this.loop?bounds.end/16:p.bars,at);this.onTempoChange?.(want);}}
      const time=this.startTime+this.scheduledStep*sd;
      // Skipped steps are never rescheduled in the past.
      if(time<earliest){this.scheduledStep++;continue;}
      if(this.loop&&local===bounds.start&&this.scheduledStep>=bounds.end){
        // A clip spanning the loop must not keep playing under its next pass.
        for(const src of this.voices){
          const voice=this.clipEnvelopes.get(src);
          if(voice&&voice.start<time)releaseClip(src,voice,time);
        }
        const origin=this.startTime;this.startTime=time-local*sd;this.schedulePartialAudio(local);this.startTime=origin;
        this.scheduleAutomation(this.ctx,this.graph,local/16,bounds.end/16,time);
      }
      this.scheduleStep(this.ctx,this.channels,local,time,true,earliest);
      const tick=this.metronome&&!this.patternMode&&!this.clipPreview?clickAt(this.getProject(),local):this.metronome&&local%4===0?{accent:local%16===0}:null;if(tick)this.click(time,tick.accent);
      this.scheduledStep++;
    }
  }
  scheduleStep(ctx,channels,step,time,live=false,minimumTime=-Infinity) {
    const p=this.getPlaybackProject(),sd=this.forcedBpm||this.tempoMapActive()?this.stepDuration:60/p.bpm/4;
    for(const tr of p.tracks)for(const originalClip of tr.clips) {
      const clip=resolvePatternClip(p,tr,originalClip);
      if((!live&&tr.mute)||clip.muted||tr.id===this.recordingTrackId)continue;
      const rel=step-clip.start*16;
      const input=channels.get(tr.id)?.input;if(!input)continue;
      if(clip.audioId){
        const start=clip.start*16;
        if(start>=step&&start<step+1&&time+(start-step)*sd>=minimumTime){const a=this.getAssets().get(clip.audioId);if(a){const v=this.clipVoice(tr,clip,a);const total=this.stepSpan(start,(clip.start+clip.length)*16,clip.length*16*sd);this.audioVoice(ctx,input,v.buffer,time+(start-step)*sd,v.offset(clip.sourceOffset||0,0),total,live,clip.gainDb,clip.id,{...clip,total,rate:v.rate});}}
        continue;
      }
      const phase=clip.patternOffset||0,period=clip.patternSteps||(tr.type==='drums'?16:32);
      if(tr.type==='drums'){
        const relative=rel+phase,event=Math.ceil(relative-1e-8),local=event-phase,eventTime=time+(event-relative)*sd;if(local<0||local>=clip.length*16||event>=relative+1-1e-8||eventTime<minimumTime-1e-8)continue;
        const swing=event%2?p.swing/100*sd*.6:0;for(const [voice,pattern] of Object.entries(clip.pattern||{})){const velocity=pattern[((event%period)+period)%period];if(velocity)this.drum(ctx,input,voice,eventTime+swing,live,instrumentParamsAt(tr,(clip.start*16+local)/16,this.automationHolds),velocity,{seed:tr.id,position:clip.start*16+local});}
        // Fine hits between grid steps (trap rolls in 32nds, 16th/8th triplets, notes pushed ahead of the beat).
        // Same pattern cycle and humanize seed as the step grid; projects without clip.hits are unchanged.
        if(clip.hits?.length){const idx=((event%period)+period)%period;for(const h of clip.hits){const at=Number(h.step);if(!(at>=idx&&at<idx+1)||!h.velocity||!Object.hasOwn(clip.pattern||{},h.voice))continue;this.drum(ctx,input,h.voice,eventTime+(at-idx)*sd,live,instrumentParamsAt(tr,(clip.start*16+local+(at-idx))/16,this.automationHolds),h.velocity,{seed:tr.id,position:clip.start*16+local+(at-idx)});}}
      }else{
        let notes=clip.notes||[];if(tr.type==='exo'&&tr.instrument.arpMode){this.exoPatternCache??=new Map();const key=tr.id+':'+clip.id,signature=JSON.stringify([notes,period,tr.instrument.arpMode,tr.instrument.arpRate,tr.instrument.arpOctaves,tr.instrument.arpGate]);let cache=this.exoPatternCache.get(key);if(cache?.signature!==signature){cache={signature,notes:exoArpeggiate(notes,period,tr.instrument)};if(this.exoPatternCache.size>512)this.exoPatternCache.clear();this.exoPatternCache.set(key,cache);}notes=cache.notes;}
        for(const n of notes){if(n.muted||n.velocity===0)continue;const cycle=Math.ceil((rel+phase-n.step-1e-8)/period),local=n.step+cycle*period-phase,absolute=clip.start*16+local,eventTime=time+(absolute-step)*sd;
          if(local<0||local>=clip.length*16||absolute<step-1e-8||absolute>=step+1-1e-8||eventTime<minimumTime-1e-8)continue;
          const swing=Math.floor(n.step)%2?p.swing/100*sd*.6:0;this.synth(ctx,input,tr.type,n.midi,eventTime+swing,Math.min(n.len,clip.length*16-local)*sd,live,instrumentParamsAt(tr,absolute/16,this.automationHolds),n.velocity??1,tr.sampler,n,{seed:tr.id,position:absolute});
        }
      }
    }
  }
  noise(ctx) {
    if(!this.noiseCache)this.noiseCache=new WeakMap();
    if(!this.noiseCache.has(ctx)){const b=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),d=b.getChannelData(0),noise=seededNoise(0x4E4F4953);for(let i=0;i<d.length;i++)d[i]=noise();this.noiseCache.set(ctx,b);}
    return this.noiseCache.get(ctx);
  }
  drum(ctx,out,voice,t,live=false,params={},velocity=1,at=null) {
    const scope=this.voiceScope(ctx),node=scope.node;
    // PULSE synth kit: per-hit variance (level, pitch, decay), never cyclic. Recorded kits keep their own.
    const hv=at&&!isRecordedDrumKit(params.kit||0)&&params.kit!==4?hitVariance(params.humanize??0,at.seed,voice,at.position):{gain:1,pitch:1,decay:1};
    velocity*=hv.gain;
    if(params.kit===4)return playBaileDrum(ctx,out,voice,t,params,velocity,scope,()=>this.noise(ctx),live?o=>this.remember(o):null);
    if(isRecordedDrumKit(params.kit||0)){
      if(!this.recordedDrums)throw Error('Le kit de batterie acoustique n’est pas chargé. Relance la lecture ou vérifie le réseau.');
      playRecordedDrum(ctx,out,voice,Math.max(t,ctx.currentTime),params,velocity,this.recordedDrums,scope,live?src=>this.remember(src):null);
      return;
    }
    if(velocity!==1){const level=node('createGain');level.gain.value=Math.max(0,Math.min(1.25,velocity));level.connect(out);out=level;}
    t=Math.max(t,ctx.currentTime);
    const g=node('createGain');g.connect(out);const P=hv.pitch,D=hv.decay;
    if(voice==='kick') {
      const o=node('createOscillator');o.frequency.setValueAtTime(150*P,t);o.frequency.exponentialRampToValueAtTime(43*P,t+.13);
      const decay=(params.decay??.38)*D;g.gain.setValueAtTime(params.punch??.85,t);g.gain.exponentialRampToValueAtTime(.001,t+decay);o.connect(g);o.start(t);o.stop(t+decay+.02);scope.watch(o);if(live)this.remember(o);
    } else if(voice==='tom'||voice==='rim'){
      const o=node('createOscillator');o.type=voice==='rim'?'triangle':'sine';o.frequency.setValueAtTime((voice==='rim'?610:155)*P,t);o.frequency.exponentialRampToValueAtTime((voice==='rim'?450:67)*P,t+.07);g.gain.setValueAtTime(voice==='rim'?.2:.4,t);g.gain.exponentialRampToValueAtTime(.001,t+(voice==='rim'?.055:.3));o.connect(g);o.start(t);o.stop(t+.33);scope.watch(o);if(live)this.remember(o);
    } else {
      const src=node('createBufferSource'),f=node('createBiquadFilter');src.buffer=this.noise(ctx);f.type=voice==='perc'?'bandpass':'highpass';f.frequency.value=(voice==='clap'?1400:voice==='perc'?950:voice==='shaker'?4200:7500)*P;f.Q.value=voice==='perc'?3:.7;src.connect(f);f.connect(g);
      const duration=(voice==='clap'?.19:voice==='open'?.3:voice==='shaker'?.1:voice==='perc'?.14:.055)*D;
      g.gain.setValueAtTime((voice==='clap'?.36:voice==='open'?.18:voice==='shaker'?.13:voice==='perc'?.3:.17)*(voice==='clap'?1:(params.hat??.75)/.75),t);g.gain.exponentialRampToValueAtTime(.001,t+duration);
      src.start(t);src.stop(t+duration+.01);scope.watch(src);if(live)this.remember(src);
      if(voice==='clap'){const o=node('createOscillator'),og=node('createGain');o.type='triangle';o.frequency.value=185;og.gain.setValueAtTime(.18,t);og.gain.exponentialRampToValueAtTime(.001,t+.1);o.connect(og);og.connect(out);o.start(t);o.stop(t+.11);scope.watch(o);if(live)this.remember(o);}
    }
  }
  synth(ctx,out,type,midi,t,duration,live=false,params={},velocity=1,sampler=null,note={},at=null) {
    const remember=live?source=>{this.remember(source);note[LIVE_VOICE]?.watch(source);}:null;
    // Base synths: ES2-style "Analog" per-note variance of pitch and level.
    if(at&&['bass','keys','lead','pad','pluck'].includes(type)&&params.analog>0){const nv=noteVariance(params.analog,at.seed,at.position);midi+=nv.cents/100;velocity*=nv.gain;}
    // Piano roll note properties (FL event editor): fine pitch in cents and per-note pan. Absent = unchanged.
    if(Number.isFinite(note?.fine)&&note.fine)midi+=Math.max(-100,Math.min(100,note.fine))/100;
    if(Number.isFinite(note?.pan)&&note.pan&&type!=='instrument'){const pn=ctx.createStereoPanner();pn.pan.value=Math.max(-1,Math.min(1,note.pan));pn.connect(out);out=pn;}
    if(type==='instrument')return;
    if(type==='sampler')return samplerVoice(ctx,out,this.getAssets().get(sampler?.assetId)?.buffer,midi,t,duration,sampler||{},params,velocity,remember);
    if(ACOUSTIC_INSTRUMENTS[type]){if(velocity<=0)return;return acousticVoice(ctx,out,type,midi,t,duration,params,velocity,this.instrumentBanks?.get(type),remember);}
    const scope=this.voiceScope(ctx),node=scope.node;scope.held=!!note[LIVE_VOICE];
    if(type==='wlvox')return playWLVocal(ctx,out,midi,t,duration,params,velocity,scope,remember);
    if(expansionVoice(ctx,out,type,midi,t,duration,params,velocity,scope,remember,note))return;
    if(warlikeInstrumentVoice(ctx,out,type,midi,t,duration,params,velocity,scope,remember))return;
    if(hardiInstrumentVoice(ctx,out,type,midi,t,duration,params,velocity,scope,remember))return;
    if(type==='origins')return originsVoice(ctx,out,midi,t,duration,params,velocity,remember);
    if(['bass','keys','lead','pad','pluck'].includes(type))return instrumentVoice(ctx,out,type,midi,t,duration,params,velocity,scope,remember,note);
    if(velocity!==1){const level=node('createGain');level.gain.value=Math.max(0,Math.min(1,velocity));level.connect(out);out=level;}
    t=Math.max(t,ctx.currentTime);if(type==='exo')return exoVoice(ctx,out,midi,t,duration,params,o=>{scope.watch(o);remember?.(o);});
  }
  audioVoice(ctx,out,buffer,t,offset,duration,live=false,gainDb=0,clipId=null,envelope={}) {
    if(offset>=buffer.duration||duration<=0)return;
    // Elastic Varispeed / preview: playbackRate scales buffer time; `duration` stays in output seconds.
    const rate=Number.isFinite(envelope.rate)&&envelope.rate>0?envelope.rate:1;
    const src=ctx.createBufferSource(),g=ctx.createGain(),level=ctx.createGain();src.buffer=buffer;if(rate!==1)src.playbackRate.value=rate;src.connect(g);g.connect(level);level.connect(out);
    const requested=duration;
    level.gain.value=dbGain(clampClipGain(gainDb));duration=Math.min(duration,(buffer.duration-offset)/rate);
    const elapsed=envelope.elapsed||0,total=envelope.total??duration,points=new Set([0,duration,Math.max(0,(envelope.fadeIn??.005)-elapsed),Math.max(0,total-(envelope.fadeOut??.005)-elapsed)]);
    if(envelope.fadeCurve==='equalPower'||envelope.fadeInTension||envelope.fadeOutTension)for(let i=1;i<64;i++){const a=(envelope.fadeIn??.005)*i/64-elapsed,b=total-(envelope.fadeOut??.005)*i/64-elapsed;if(a>0&&a<duration)points.add(a);if(b>0&&b<duration)points.add(b);}
    // A seek enters mid-waveform; a short asset can end before its authored fade-out.
    const edge=Math.min(CLIP_EDGE_SECONDS,duration/2);
    const resume=live&&elapsed>0,short=live&&(elapsed+duration<total-1e-7||duration<requested-1e-7);
    if(resume)points.add(edge);
    if(short)points.add(duration-edge);
    const times=[...points].filter(x=>x>=0&&x<=duration).sort((a,b)=>a-b);
    const events=[];
    times.forEach((delta,i)=>{
      const scale=Math.min(1,resume?delta/edge:1,short?(duration-delta)/edge:1);
      const value=fadeValue(envelope,elapsed+delta,total)*scale,time=t+delta;
      g.gain[i?'linearRampToValueAtTime':'setValueAtTime'](value,time);
      if(live)events.push({time,value});
    });
    if(live)this.clipEnvelopes.set(src,{ctx,start:t,end:t+duration,gain:g.gain,points:events});
    if(live&&clipId){if(!this.audioLevels.has(clipId))this.audioLevels.set(clipId,new Set());this.audioLevels.get(clipId).add(level);src.addEventListener('ended',()=>{const nodes=this.audioLevels.get(clipId);nodes?.delete(level);if(nodes?.size===0)this.audioLevels.delete(clipId);});}
    src.start(t,offset,duration*rate);if(live)this.remember(src);
  }
  // Tempo-synced processors (FORGE TREMOR) follow the song grid: origin = context time of step 0.
  applyTransportOrigin(graph,origin,ctx){if(!graph||!Number.isFinite(origin))return;ctx.__songOrigin=origin;const now=ctx.currentTime,visit=ch=>{for(const m of Object.values(ch.pack?.modules||{}))m.setOrigin?.(origin,now);for(const child of ch.instanceChannels?.values()||[])visit(child);};for(const ch of graph.channels.values())visit(ch);}
  clipVoice(tr,clip,asset){const plan=voicePlan(tr,clip,asset,this.elasticCache??=new Map());if(plan.preview)this.renderElastic(tr,clip,asset);return plan;}
  // Background WSOLA render of an elastic clip, cached per file, ratio and algorithm.
  renderElastic(tr,clip,asset){
    const cache=this.elasticCache??=new Map(),ratio=clipStretch(tr,clip),mode=elasticMode(tr),key=elasticKey(clip,ratio,mode);
    if(cache.has(key))return Promise.resolve(cache.get(key));
    const buffer=asset.buffer,channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i).slice());
    const job=new Promise((resolve,reject)=>{const worker=new Worker(new URL('./stretch-worker.js',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>{if(data.progress!==undefined)return;worker.terminate();if(data.error)return reject(Error(data.error));
        const out=new AudioBuffer({numberOfChannels:data.channels.length,length:data.channels[0].length,sampleRate:buffer.sampleRate});data.channels.forEach((c,i)=>out.copyToChannel(c,i));resolve(out);};
      worker.onerror=e=>{worker.terminate();reject(Error(e.message||'Étirement impossible.'));};
      worker.postMessage({channels,sampleRate:buffer.sampleRate,ratio,profile:mode},channels.map(c=>c.buffer));})
      .then(out=>{cache.set(key,out);this.onElasticReady?.(key);return out;},error=>{cache.delete(key);throw error;});
    cache.set(key,job);job.catch(()=>{});return job;
  }
  prepareElastic(project=this.getProject(),assets=this.getAssets()){
    const jobs=[];for(const tr of project.tracks)for(const clip of tr.clips)if(!clip.muted&&needsRender(tr,clip)){const a=assets.get(clip.audioId);if(a?.buffer)jobs.push(this.renderElastic(tr,clip,a));}
    return Promise.all(jobs);
  }
  click(t,accent) {const o=this.ctx.createOscillator(),g=this.ctx.createGain();o.frequency.value=accent?1200:850;g.gain.setValueAtTime(.09,t);g.gain.exponentialRampToValueAtTime(.001,t+.035);o.connect(g);g.connect(this.master);o.start(t);o.stop(t+.04);this.remember(o);}
  async noteOn(token,type,note,trackId,velocity=1){
    if(type==='instrument'||velocity<=0)return false;
    this.liveNotes??=new Map();this.noteOff(token,true);
    if(this.liveNotes.size>=32)this.noteOff(this.liveNotes.keys().next().value,true);
    const entry={trackId,type};this.liveNotes.set(token,entry);
    try{
      await this.init();if(ACOUSTIC_INSTRUMENTS[type])await this.prepareBank(this.ctx,type);
      const tr=this.getProject().tracks.find(t=>t.id===trackId);
      if(this.liveNotes.get(token)!==entry)return false;
      if(!tr||tr.type!==type){this.liveNotes.delete(token);return false;}
      this.liveVoicePool??=new Set();if(this.liveVoicePool.size>=64){const oldest=this.liveVoicePool.values().next().value;oldest.stop(true);this.liveVoicePool.delete(oldest);}
      const voice=createLiveVoice(this.ctx,this.channels.get(trackId).input,{release:tr.instrument?.release,onEnded:()=>{this.liveVoicePool.delete(voice);if(this.liveNotes.get(token)===entry)this.liveNotes.delete(token);}});
      this.liveVoicePool.add(voice);
      entry.voice=voice;
      this.synth(this.ctx,voice.input,type,note,this.ctx.currentTime,LIVE_NOTE_SECONDS,true,this.playing?instrumentParamsAt(tr,this.getPosition()/16,this.automationHolds):tr.instrument,velocity,tr.sampler,{[LIVE_VOICE]:voice});
      if(!voice.sources.size){voice.stop();this.liveNotes.delete(token);return false;}
      return true;
    }catch(error){this.noteOff(token,true);this.onSampleStatus?.({type,error:error.message});return false;}
  }
  noteOff(token,immediate=false){const entry=this.liveNotes?.get(token);if(!entry)return;this.liveNotes.delete(token);entry.voice?.stop(immediate);}
  stopLiveNotes(){for(const token of this.liveNotes?.keys()||[])this.noteOff(token,true);for(const voice of this.liveVoicePool||[])voice.stop(true);this.liveVoicePool?.clear();}
  async preview(type,note=57,trackId=null,velocity=1) {if(this.sessionPreview?.state.status!=='idle')this.stopPreview();if(type==='instrument'){this.onSampleStatus?.({type,error:'Charge un instrument sur cette piste pour jouer les notes.'});return false;}try{await this.init();if(ACOUSTIC_INSTRUMENTS[type])await this.prepareBank(this.ctx,type);const tr=this.getProject().tracks.find(t=>trackId?t.id===trackId:t.type===type);const out=tr?this.channels.get(tr.id).input:this.previewOutput(type);if(Object.hasOwn(DRUM_VOICES,type))this.drum(this.ctx,this.master,type,this.ctx.currentTime,true);else this.synth(this.ctx,out,type,note,this.ctx.currentTime,.6,true,tr?.instrument,velocity,tr?.sampler);}catch(error){this.onSampleStatus?.({type,error:error.message});return false;}}
  stopPreview(invalidate=true){if(invalidate){this.previewRequest=(this.previewRequest||0)+1;this.sessionPreview?.stop();}for(const source of this.previewVoices||[]){try{source.stop();}catch(ignoredError){noteIgnored(ignoredError,'audio · stop')}}this.previewVoices=new Set();}
  // AE.04: auditions that bypass a track still hear the instrument's trim (revision 8), like playback does.
  // One gain per instrument type, kept for the context; a preview through a track is trimmed by its channel.
  previewOutput(type){
    const db=instrumentTrimDb(type,DSP_REVISION);if(!db||!this.ctx||!this.master)return this.master;
    const cache=this.previewTrims?.master===this.master?this.previewTrims:(this.previewTrims={master:this.master,nodes:new Map()});
    let node=cache.nodes.get(type);if(!node){node=this.ctx.createGain();node.connect(this.master);cache.nodes.set(type,node);}
    node.gain.value=10**(db/20);return node;
  }
  capturePreview(callback){this.stopPreview(false);const before=new Set(this.voices);callback();this.previewVoices=new Set([...this.voices].filter(source=>!before.has(source)));}
  async previewPreset(type,params){this.stopPreview();const request=this.previewRequest;await this.init();if(ACOUSTIC_INSTRUMENTS[type])await this.prepareBank(this.ctx,type);if(type==='drums'&&isRecordedDrumKit(params?.kit||0))this.recordedDrums=await loadRecordedDrumKit(this.ctx);
   if(request!==this.previewRequest)return;this.capturePreview(()=>{const t=this.ctx.currentTime+.03;if(ACOUSTIC_INSTRUMENTS[type]){const sustained=['violin','cello'].includes(type),melody=['flute','trumpet'].includes(type),notes=melody?[72,74,76,79]:[48,60,64,67];notes.forEach((midi,i)=>this.synth(this.ctx,this.master,type,midi,t+(sustained?0:i*.18),sustained?1.6:melody?.35:.8,true,params,[.45,.65,.8,.95][i]));}else if(type==='exo'){const sd=60/this.getProject().bpm/4,notes=exoArpeggiate([57,60,64].map(midi=>({midi,step:0,len:16,velocity:.8})),16,params);for(const n of notes)this.synth(this.ctx,this.master,'exo',n.midi,t+n.step*sd,n.len*sd,true,params,n.velocity);}else if(type==='drums'){const pattern=DRUM_GROOVES[0].pattern,sd=60/120/4;for(let i=0;i<16;i++)for(const [voice,steps] of Object.entries(pattern))if(steps[i])this.drum(this.ctx,this.master,voice,t+i*sd,true,params);}else{const notes=type==='bass'?[33]:type==='lead'?[69]:type==='pluck'?[69,72,76]:[57,60,64];notes.forEach((midi,i)=>this.synth(this.ctx,this.master,type,midi,t+(type==='pluck'?i*.15:0),type==='pad'?1.4:.55,true,params));}});}
  async previewGroove(groove){this.stopPreview();const request=this.previewRequest;await this.init();if(request!==this.previewRequest)return;this.capturePreview(()=>{const t=this.ctx.currentTime+.03,sd=60/groove.bpm/4;for(let i=0;i<16;i++)for(const [voice,steps] of Object.entries(groove.pattern))if(steps[i])this.drum(this.ctx,this.master,voice,t+i*sd,true);});}
  // AE.13: imported impulse responses are project media, found by asset id in this engine's assets.
  bindImpulses(ctx){bindImpulseResolver(ctx,id=>this.getAssets?.()?.get(id)?.buffer||null);}
  async renderDrumWav(voice,params={}){if(!Object.hasOwn(DRUM_VOICES,voice))throw new Error('Percussion inconnue.');const ctx=new OfflineAudioContext(1,44100,44100);if(isRecordedDrumKit(params.kit||0))this.recordedDrums=await loadRecordedDrumKit(ctx);this.drum(ctx,ctx.destination,voice,.01,false,params);return bufferToWav(await ctx.startRendering());}
  async renderRange({sampleRate=44100,startBar=0,endBar=this.getProject().bars,tail=true,captureId=null,preFader=false,clean=false,project=null,assets=null,signal}={}){
    signal?.throwIfAborted();
    const p=structuredClone(project||this.getProject());upgradeProject(p,assets||this.getAssets?.()||new Map());if(clean){for(const t of p.tracks)for(const e of Object.values(t.effects||{}))e.enabled=false;p.mastering={bypass:true};}
    const getAssets=assets?()=>assets:this.getAssets,renderer=new AudioEngine(()=>p,getAssets),sd=60/p.bpm/4,start=startBar*16,end=endBar*16,mapped=hasTempoMap(p),at=step=>mapped?.01+spanSeconds(p,start,step):.01+(step-start)*sd,duration=(mapped?spanSeconds(p,start,end):(end-start)*sd)+(tail?packTail(p,e=>impulseTailSeconds(e,getAssets()?.get(e.irAssetId)?.buffer?.duration)):0)+.01+routingLatency(p.tracks,sampleRate,DSP_REVISION)+masterRackLatency(masteringSettings(p.mastering),sampleRate,DSP_REVISION);
    if(![44100,48000,96000].includes(sampleRate)||![startBar,endBar,duration].every(Number.isFinite)||startBar<0||end<=start||duration<=0)throw Error('Plage ou fréquence de rendu invalide.');
    if(duration*sampleRate*2*8>768*1024*1024)throw Error('Rendu trop volumineux : exporte une plage plus courte ou choisis une fréquence plus basse.');
    for(const tr of p.tracks)for(const clip of tr.clips)if(clip.audioId&&!clip.muted&&clip.start<endBar&&clip.start+clip.length>startBar&&!getAssets().get(clip.audioId)?.buffer)throw Error('Un fichier audio est manquant : '+(clip.name||tr.name||clip.audioId)+'. Réimporte-le avant l’export.');
    // Exports and prints always use the rendered Elastic Audio, never the Varispeed preview.
    renderer.elasticCache=this.elasticCache??=new Map();await renderer.prepareElastic(p,getAssets());signal?.throwIfAborted();
    const ctx=new OfflineAudioContext(2,Math.ceil(duration*sampleRate),sampleRate);renderer.bindImpulses(ctx);await renderer.prepareInstruments(ctx,p);await prepareStudioContext(ctx);const graph=renderer.buildGraph(ctx,{captureId,preFader});
    for(const tr of p.tracks)for(const clip of tr.clips)if(clip.audioId&&!clip.muted&&clip.start*16<start&&(clip.start+clip.length)*16>start){const a=getAssets().get(clip.audioId);if(a){const v=renderer.clipVoice(tr,clip,a);const stop=Math.min((clip.start+clip.length)*16,end);renderer.audioVoice(ctx,graph.channels.get(tr.id).input,v.buffer,.01,v.offset(clip.sourceOffset||0,renderer.stepSpan(clip.start*16,start,(start-clip.start*16)*sd)),renderer.stepSpan(start,stop,Math.min((clip.start+clip.length)*16-start,end-start)*sd),false,clip.gainDb,clip.id,{...clip,total:renderer.stepSpan(clip.start*16,(clip.start+clip.length)*16,clip.length*16*sd),elapsed:renderer.stepSpan(clip.start*16,start,(start-clip.start*16)*sd),rate:v.rate});}}
    if(mapped){
      // Automation is laid out tempo segment by tempo segment, each with its own seconds per bar.
      for(const segment of tempoSegments(p)){const a=Math.max(segment.start,start),b=Math.min(segment.end,end);if(b<=a)continue;renderer.forcedBpm=segment.bpm;renderer.scheduleAutomation(ctx,graph,a/16,b/16,at(a));}
      renderer.forcedBpm=tempoAtStep(p,start);renderer.applyTransportOrigin(graph,.01-start*renderer.stepDuration,ctx);
    }else{
    renderer.scheduleAutomation(ctx,graph,startBar,endBar,.01);
    renderer.applyTransportOrigin(graph,.01-start*sd,ctx);
    }
    try{const buffer=await renderScheduled(ctx,{start,end,stepSeconds:mapped?Math.min(...tempoSegments(p).map(x=>15/x.bpm)):sd,signal,schedule:i=>{if(mapped)renderer.forcedBpm=tempoAtStep(p,i);renderer.scheduleStep(ctx,graph.channels,i,mapped?at(i):.01+(i-start)*sd,false,.01);}});signal?.throwIfAborted();return buffer;}finally{for(const ch of graph.channels.values())renderer.disposeChannel(ch);for(const split of graph.mastering.splitNodes.values())split.dispose();for(const stage of graph.mastering.effects.values())stage.dispose();graph.mastering.peakProcessor?.dispose();graph.mastering.press?.dispose();}
  }
  async exportWav(options={}){
    const buffer=await this.renderRange(options);
    if(options.inspectRender)await options.inspectRender(buffer);
    options.signal?.throwIfAborted();
    if(options.writer)return writeWav(buffer,options.writer,options);
    if(options.asBlob)return encodeWavBlob(buffer,options);
    return encodeWav(buffer,options);
  }

}

export function bufferToWav(buffer,options={}){return encodeWav(buffer,options);}
