// Same detector law as the original VOX CLEAN processor.
export function voxCleanControl(range,x){
 const relative=Math.abs(x)*32;
 return relative<=1?0:Math.max(10**(-range/20),relative**(-.75))-1;
}
export function voxCleanCurve(range){return Float32Array.from({length:4097},(_,i)=>voxCleanControl(range,i/2048-1));}
export function voxCleanReduction(control){return 20*Math.log10(Math.max(1e-6,1+Math.min(0,Number.isFinite(control)?control:0)));}

// Noise expander (VOX CLEAN, between phrases). x = smoothed |signal| scaled so that 1/32 is the threshold.
// Below the threshold the gain follows a 1:2 downward expansion, never below −range dB; above, unity.
export function voxGateControl(range,x){
 const relative=Math.abs(x)*32;if(relative>=1)return 0;
 return Math.max(10**(-range/20),relative)-1;
}
export function voxGateCurve(range){return Float32Array.from({length:4097},(_,i)=>voxGateControl(range,i/2048-1));}
