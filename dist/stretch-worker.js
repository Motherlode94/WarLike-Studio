import {stretchAudio,transposeAudio,ELASTIC_PROFILES} from './stretch-dsp.js?v=0.14.0';
self.onmessage=({data})=>{try{let channels=data.channels;if(data.semitones)channels=transposeAudio(channels,data.semitones);const pitchRate=2**((data.semitones||0)/12);const ratio=data.ratio*pitchRate,profile=ELASTIC_PROFILES[data.profile]||ELASTIC_PROFILES.polyphonic,run=(c,r,cb)=>stretchAudio(c,data.sampleRate,r,cb,profile);
  // Two bounded WSOLA passes cover combined pitch and time transforms.
  if(ratio>2){channels=run(channels,2);channels=run(channels,ratio/2,p=>postMessage({progress:p}));}else if(ratio<.5){channels=run(channels,.5);channels=run(channels,ratio/.5,p=>postMessage({progress:p}));}else channels=run(channels,ratio,p=>postMessage({progress:p}));
  postMessage({channels},channels.map(c=>c.buffer));}catch(error){postMessage({error:error.message});}};
