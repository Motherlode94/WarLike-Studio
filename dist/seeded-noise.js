// Deterministic white noise (mulberry32). AURA's impulse response and the shared noise buffer used to be
// drawn with Math.random(): every render, every playback and every export of a session sounded slightly
// different, and what one heard was never exactly what was exported. Same statistics, fixed seed.
export function seededNoise(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296*2-1;};}
