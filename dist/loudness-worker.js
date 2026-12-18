import {measureLoudness} from './loudness.js';
self.onmessage=({data})=>{try{postMessage({result:measureLoudness(data.channels,data.sampleRate)});}catch(error){postMessage({error:error.message});}};
